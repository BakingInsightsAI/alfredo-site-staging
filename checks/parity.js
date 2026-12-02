/* Does the rebuild say exactly what the current site says?

   The v14 preview is a different renderer reading the same YAML. The one
   thing that must not change while that happens is the words, so this
   takes the visible text of every page from both builds and compares
   them.

   It compares normalised multisets of strings, not documents. Two
   reasons. Whitespace and element boundaries differ between jinja and
   Astro output for reasons a reader never sees, so a character diff
   reports noise. And the brief allows the home page's detail block to be
   re-ordered into two blocks using the wording that is already there,
   which a set comparison is blind to by design: re-ordering is allowed,
   losing or inventing a sentence is not.

   Anything that is in one build and not the other is a failure unless it
   is on ALLOWED below. That list is the brief's own list and nothing
   else: every entry has to be justified by the prompt that asked for it.

       node checks/parity.js
       OLD=http://127.0.0.1:8806/alfredo-site-staging/ \
       NEW=http://127.0.0.1:8806/alfredo-site-staging/next/ node checks/parity.js
*/
const { chromium } = require('playwright');
const EXE = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const OLD = process.env.OLD || 'http://127.0.0.1:8806/alfredo-site-staging/';
const NEW = process.env.NEW || 'http://127.0.0.1:8806/alfredo-site-staging/next/';
const PAGES = (process.env.PAGES || 'index.html,product.html,honesty.html,pilot.html,pricing.html,faq.html').split(',');

/* The only differences the brief allows. Each is [page, side, text]:
   "new" means the string may appear in the rebuild and not in the current
   site. Nothing may ever disappear from the current site. */
const ALLOWED = [
  ['index.html', 'new', 'Not right now'],
];

/* Every string a reader can see, in document order, normalised. Hidden
   text is left out the way a reader leaves it out: display, visibility,
   the hidden attribute and zero sized boxes. Text that is merely behind a
   closed disclosure IS included, because a reader can open it and the
   words are in the page either way. */
const READ = `() => {
  const out = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walk.nextNode())) {
    const t = n.nodeValue.replace(/\\s+/g, ' ').trim();
    if (!t) continue;
    const e = n.parentElement;
    if (!e) continue;
    if (e.closest('script, style, noscript, .skip, .sr-only')) continue;
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    out.push(t);
  }
  /* innerText, not a join of the nodes above: joining them inserts a
     separator that hides the very thing this is for, a lost space at a
     node boundary. innerText is what the browser lays out, so it
     collapses whitespace the way a reader sees it collapsed. */
  return { nodes: out, whole: (document.body.innerText || '').replace(/\s+/g, ' ').trim() };
}`;

const bag = (list) => {
  const m = new Map();
  list.forEach((s) => m.set(s, (m.get(s) || 0) + 1));
  return m;
};

/* The multiset comparison above reads text nodes one at a time, so it is
   blind to the space BETWEEN two of them. That is not hypothetical: the
   rebuilt h1 rendered "Alfredo finds whatyour reports miss." and every
   string in it still matched, because "Alfredo finds what" and "your
   reports miss." are separate nodes in both builds.

   So the whole page is compared as one run of text as well. That catches
   a lost or gained space at a node boundary, which the sets cannot, and
   it is reported as the first difference rather than as a wall of
   characters. */
const firstDifference = (a, b) => {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  const from = Math.max(0, i - 48);
  return { at: i, old: a.slice(from, i + 48), neu: b.slice(from, i + 48) };
};

let bad = 0;
(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();

  const read = async (url) => {
    const r = await pg.goto(url, { waitUntil: 'networkidle' });
    if (!r || r.status() !== 200) return null;
    await pg.waitForTimeout(500);
    return pg.evaluate(eval('(' + READ + ')'));
  };

  for (const p of PAGES) {
    const ra = await read(OLD + p);
    const rc = await read(NEW + p);
    const a = ra && ra.nodes;
    const c = rc && rc.nodes;
    if (!ra) { console.log(`\n  CANNOT READ ${OLD + p}`); bad++; continue; }
    if (!rc) { console.log(`\n  ${p.padEnd(13)} not built yet in the rebuild`); bad++; continue; }

    const A = bag(a), C = bag(c);
    const missing = [], extra = [];
    for (const [s, n] of A) { const d = n - (C.get(s) || 0); if (d > 0) missing.push([s, d]); }
    for (const [s, n] of C) { const d = n - (A.get(s) || 0); if (d > 0) extra.push([s, d]); }

    const allowedNew = ALLOWED.filter((x) => x[0] === p && x[1] === 'new').map((x) => x[2]);
    const realExtra = extra.filter(([s]) => !allowedNew.includes(s));
    const okd = extra.filter(([s]) => allowedNew.includes(s));

    /* the same text, as one run, with the allowed additions taken out
       so the comparison is like for like */
    let ja = ra.whole;
    let jc = rc.whole;
    allowedNew.forEach((s) => { jc = jc.split(s + ' ').join('').split(s).join(''); });
    ja = ja.replace(/\s+/g, ' ').trim();
    jc = jc.replace(/\s+/g, ' ').trim();
    const runMatches = ja === jc;

    const clean = missing.length === 0 && realExtra.length === 0 && runMatches;
    if (!clean) bad++;
    console.log(`\n  ${clean ? 'pass' : 'FAIL'}  ${p.padEnd(13)} ${a.length} strings in the current site, ${c.length} in the rebuild`);
    okd.forEach(([s, n]) => console.log(`          allowed by the brief: "${s}"${n > 1 ? ' x' + n : ''}`));
    missing.forEach(([s, n]) => console.log(`          MISSING from the rebuild${n > 1 ? ' (x' + n + ')' : ''}: "${s.slice(0, 96)}"`));
    realExtra.forEach(([s, n]) => console.log(`          ADDED by the rebuild${n > 1 ? ' (x' + n + ')' : ''}:   "${s.slice(0, 96)}"`));
    if (!runMatches && missing.length === 0 && realExtra.length === 0) {
      const d = firstDifference(ja, jc);
      console.log(`          every string matches, but the text reads differently at character ${d.at}:`);
      console.log(`            current site: ...${d.old}...`);
      console.log(`            the rebuild:  ...${d.neu}...`);
    }
  }

  await b.close();
  console.log(bad ? `\n  ${bad} PAGE(S) DO NOT MATCH` : '\n  every page says exactly what it says today');
  process.exit(bad ? 1 : 0);
})();
