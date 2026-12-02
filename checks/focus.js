/* Focus states, tested the way a person meets them: by pressing Tab.
   Programmatic .focus() does not reliably match :focus-visible, and it
   also reaches controls that are display:none or visually hidden, so the
   first version of this check reported nine faults that were all its own.

   For each stop in the real tab order: is there a visible ring on the
   focused element, or on the element the stylesheet draws it for, which
   for a visually hidden radio is the sibling it labels. */
const { chromium } = require('playwright');
const EXE = '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/';
const PAGES = ['index.html', 'product.html', 'honesty.html', 'pricing.html', 'pilot.html', 'faq.html'];

(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });
  let stops = 0, bad = 0;
  for (const W of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width: W, height: 900 }, isMobile: W < 900, hasTouch: W < 900 });
    const pg = await ctx.newPage();
    for (const p of PAGES) {
      await pg.goto(BASE + p, { waitUntil: 'networkidle' });
      await pg.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.body.focus(); });
      const misses = [];
      let seen = new Set();
      for (let i = 0; i < 90; i++) {
        await pg.keyboard.press('Tab');
        const r = await pg.evaluate(() => {
          const e = document.activeElement;
          if (!e || e === document.body) return null;
          const ring = el => {
            const cs = getComputedStyle(el);
            const ow = parseFloat(cs.outlineWidth) || 0;
            return (cs.outlineStyle !== 'none' && ow >= 1.5) || (cs.boxShadow && cs.boxShadow !== 'none');
          };
          // the stylesheet may draw the ring on a sibling the control labels
          const partner = e.nextElementSibling;
          const cs = getComputedStyle(e);
          const hiddenControl = parseFloat(cs.opacity) === 0 || cs.clip === 'rect(0px, 0px, 0px, 0px)';
          const ok = ring(e) || (partner && ring(partner));
          const id = (e.tagName + '.' + ((e.className || '').toString().split(' ')[0] || '') + ':' + (e.textContent || '').trim().slice(0, 18));
          return { id, ok, hiddenControl, tag: e.tagName,
                   outline: cs.outlineWidth + ' ' + cs.outlineStyle,
                   partnerOutline: partner ? getComputedStyle(partner).outlineWidth + ' ' + getComputedStyle(partner).outlineStyle : 'none' };
        });
        if (!r) break;
        if (seen.has(r.id) && i > 4) break;   // wrapped around
        seen.add(r.id);
        stops++;
        if (!r.ok) { misses.push(r); bad++; }
      }
      if (misses.length) {
        console.log(`    ${W}px ${p}: ${misses.length} tab stop(s) with no visible ring`);
        misses.slice(0, 4).forEach(m => console.log(`      ${m.id}  self[${m.outline}] sibling[${m.partnerOutline}]`));
      }
    }
    await ctx.close();
  }
  console.log(`  ${stops} real tab stops checked at 1440 and 390, ${bad} without a visible focus ring`);
  await b.close();
})();
