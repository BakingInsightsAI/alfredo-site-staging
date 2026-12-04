/* Nothing is said twice on the same page.

   Several pages told the reader the same thing in two places: the hero
   repeated the section directly below it, a note under a list repeated
   the note above it, a part's paragraph was also its stage footer, and
   Why trust it told About's origin story word for word. Repetition
   reads as padding, and it costs the reader the one thing a page can
   give them, which is the sense that every line is worth reading.

   Any run of visible text longer than 40 characters that appears twice
   on a page is a failure. Navigation is excluded: the header, the menu
   sheet, the footer and the chapter strip repeat by design, and so are
   the two halves of a control that swaps its own label.

       node checks/dup.js
       ENGINE=webkit BASE=.../next/ node checks/dup.js                */
const { ENGINE, launch } = require('./engine.js');
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/next/';
const PAGES = (process.env.PAGES || 'index.html,product.html,honesty.html,pricing.html,pilot.html,faq.html').split(',');
const LONGER_THAN = 40;

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

const READ = (min) => {
  const SKIP = 'header, .sheet, footer, .chnav, .skip, .staging-bar, .sr-only, [hidden], [aria-hidden="true"]';
  const seen = new Map();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const t = n.nodeValue.replace(/\s+/g, ' ').trim();
    if (t.length <= min) continue;
    const el = n.parentElement;
    if (!el || el.closest(SKIP)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    seen.set(t, (seen.get(t) || 0) + 1);
  }
  return [...seen.entries()].filter(([, c]) => c > 1).map(([t, c]) => `${c}x "${t.slice(0, 60)}"`);
};

(async () => {
  const b = await launch();
  console.log(`\n  engine: ${ENGINE}`);
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const pg = await ctx.newPage();
  for (const p of PAGES) {
    await pg.goto(BASE + p, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(450);
    const dups = await pg.evaluate(READ, LONGER_THAN);
    ok(dups.length === 0,
       `${p.padEnd(13)} says nothing twice` + (dups.length ? `, BUT ${dups.length}: ${dups.slice(0, 3).join(' | ')}` : ''));
  }
  await ctx.close();
  await b.close();
  console.log(bad ? `\n  ${bad} PAGE(S) REPEAT THEMSELVES\n` : '\n  every page says each thing once\n');
  process.exit(bad ? 1 : 0);
})();
