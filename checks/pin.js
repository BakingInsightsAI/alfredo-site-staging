/* What is pinned to the top of the window, on every page, at both sizes.

   Two rules, both of which this site has broken:

   1. At most ONE bar is pinned at a time. The product page used to have
      a floating header and a chapter strip, and scrolling gave you both,
      one under the other, eating a third of a phone screen.
   2. A pinned bar sits FLUSH to the top edge. A bar that pins with a gap
      above it shows a stripe of the page sliding past over the top of
      it, which reads as a rendering fault rather than a design.

   A bar is anything fixed or sticky that is wide, tall enough to hold
   words, and near the top once the page has moved. Decoration is not a
   bar: the drifting light is fixed and full height and takes no
   pointer, and the grain is a fixed overlay with no box of its own.

       node checks/pin.js
       BASE=.../next/ node checks/pin.js                               */
const { chromium } = require('playwright');
const EXE = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/next/';
const PAGES = (process.env.PAGES || 'index.html,product.html,honesty.html,pilot.html,pricing.html,faq.html').split(',');

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

/* Runs in the page: everything pinned near the top, as a reader meets it. */
const BARS = `() => {
  const out = [];
  document.querySelectorAll('body *').forEach(el => {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'sticky') return;
    if (cs.visibility === 'hidden' || cs.display === 'none') return;
    if (parseFloat(cs.opacity) < 0.05) return;
    /* Decoration, not a bar: it takes no pointer and carries no text. */
    if (cs.pointerEvents === 'none') return;
    const r = el.getBoundingClientRect();
    if (r.width < innerWidth * 0.5) return;        // a bar spans the window
    if (r.height < 24 || r.height > innerHeight * 0.5) return;
    if (r.top > 120 || r.bottom < 0) return;        // near the top, or not a bar
    /* A bar inside another bar is the same bar. */
    out.push({
      name: (el.className || '').toString().split(' ')[0] || el.tagName.toLowerCase(),
      top: Math.round(r.top), height: Math.round(r.height),
      el: el,
    });
  });
  const kept = out.filter(a => !out.some(b2 => b2.el !== a.el && b2.el.contains(a.el)));
  return kept.map(k => ({ name: k.name, top: k.top, height: k.height }));
}`;

(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });

  for (const [w, h, phone] of [[390, 844, true], [1440, 900, false]]) {
    console.log(`\n  ${w} by ${h}`);
    for (const p of PAGES) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });
      const pg = await ctx.newPage();
      await pg.goto(BASE + p, { waitUntil: 'networkidle' });
      await pg.waitForTimeout(400);

      /* Partway down, which is where a page has both of them if it is
         ever going to, and then further down again.

         Not at rest: before the page moves, the header is a pill
         floating under the top edge on purpose, and that is the design
         rather than a pinned bar with a gap. The rule is about what
         happens once a reader scrolls, which is when a bar stops being
         part of the page and starts being furniture over it. */
      const sawTwo = [];
      const floating = [];
      for (const y of [600, 1600, 3000]) {
        await pg.evaluate((d) => scrollTo(0, d), y);
        await pg.waitForTimeout(450);
        const bars = await pg.evaluate(eval('(' + BARS + ')'));
        if (bars.length > 1) sawTwo.push(`${y}px: ` + bars.map(x => `.${x.name} at ${x.top}`).join(' and '));
        bars.filter(x => x.top > 1).forEach(x => floating.push(`${y}px: .${x.name} pinned ${x.top}px below the top edge`));
      }
      ok(sawTwo.length === 0,
         `${p.padEnd(13)} one bar at a time${sawTwo.length ? ', BUT ' + sawTwo.join(' | ') : ''}`);
      ok(floating.length === 0,
         `${p.padEnd(13)} flush to the top edge${floating.length ? ', BUT ' + floating.join(' | ') : ''}`);
      await ctx.close();
    }
  }

  await b.close();
  console.log(bad ? `\n  ${bad} PINNED BAR PROBLEM(S)` : '\n  never two pinned bars, and never one with a gap above it');
  process.exit(bad ? 1 : 0);
})();
