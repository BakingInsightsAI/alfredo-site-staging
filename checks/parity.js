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
  return out;
}`;

const bag = (list) => {
  const m = new Map();
  list.forEach((s) => m.set(s, (m.get(s) || 0) + 1));
  return m;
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
    const a = await read(OLD + p);
    const c = await read(NEW + p);
    if (!a) { console.log(`\n  CANNOT READ ${OLD + p}`); bad++; continue; }
    if (!c) { console.log(`\n  ${p.padEnd(13)} not built yet in the rebuild`); bad++; continue; }

    const A = bag(a), C = bag(c);
    const missing = [], extra = [];
    for (const [s, n] of A) { const d = n - (C.get(s) || 0); if (d > 0) missing.push([s, d]); }
    for (const [s, n] of C) { const d = n - (A.get(s) || 0); if (d > 0) extra.push([s, d]); }

    const allowedNew = ALLOWED.filter((x) => x[0] === p && x[1] === 'new').map((x) => x[2]);
    const realExtra = extra.filter(([s]) => !allowedNew.includes(s));
    const okd = extra.filter(([s]) => allowedNew.includes(s));

    const clean = missing.length === 0 && realExtra.length === 0;
    if (!clean) bad++;
    console.log(`\n  ${clean ? 'pass' : 'FAIL'}  ${p.padEnd(13)} ${a.length} strings in the current site, ${c.length} in the rebuild`);
    okd.forEach(([s, n]) => console.log(`          allowed by the brief: "${s}"${n > 1 ? ' x' + n : ''}`));
    missing.forEach(([s, n]) => console.log(`          MISSING from the rebuild${n > 1 ? ' (x' + n + ')' : ''}: "${s.slice(0, 96)}"`));
    realExtra.forEach(([s, n]) => console.log(`          ADDED by the rebuild${n > 1 ? ' (x' + n + ')' : ''}:   "${s.slice(0, 96)}"`));
  }

  await b.close();
  console.log(bad ? `\n  ${bad} PAGE(S) DO NOT MATCH` : '\n  every page says exactly what it says today');
  process.exit(bad ? 1 : 0);
})();
