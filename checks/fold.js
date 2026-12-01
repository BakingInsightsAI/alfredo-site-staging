/* The phone first screen is 700px tall.

   The home page is the Action Center now, so the rule is about reaching
   it rather than about reading a hero. Above 700, at 320, 360, 390 and
   430, after the fonts have loaded and with the staging banner in place:

     - the founding pill;
     - the headline;
     - the top edge of the Action Center frame;
     - the whole of its first suggestion, which is the thing the page
       asks the visitor to tap.

   A measurement that cannot find its element is a failure, not a skip:
   a renamed class used to make this check quietly measure nothing.      */
const { chromium } = require('playwright');
const EXE = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const BASE = (process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/') + 'index.html';

/* name, selector, which edge has to clear the fold, and whether it must.
   On a phone the first suggestion's own header is what has to be
   reachable; its opened body is taller than a phone screen and is not
   expected to fit. */
const PHONE = [
  ['pill',       '.founding-pill',     'bottom', true],
  ['headline',   '.intro-heading',     'bottom', true],
  ['tap line',   '.intro-tap',         'bottom', false],
  ['frame top',  '.appwin',            'top',    true],
  ['first card', '.acard.is-first .acard-head', 'bottom', true],
];

/* On a laptop the whole of the open first card has to be there, because
   the point of opening it is that a visitor sees a finished insight
   without touching anything. 1301 by 793 is the tighter of the two. */
const LAPTOP = [
  ['headline',   '.intro-heading',            'bottom', true],
  ['frame top',  '.appwin',                   'top',    true],
  ['open card',  '.acard.is-first .acard-body', 'bottom', true],
  ['steps',      '.guide',                    'bottom', false],
  ['cta',        '.hero-actions .btn',        'bottom', false],
];

/* The other heroes fill the laptop first screen too: each one has its
   words on the left and something worth looking at on the right. */
const OTHERS = [
  ['honesty.html', '.split-art .panel'],
  ['pilot.html',   '.pagehead-fig'],
  ['pricing.html', '.split-art .founding-block'],
];

const ROOT = (process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/');

(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });
  let worst = 0;
  const sizes = [[320, 700, true], [360, 700, true], [390, 700, true], [430, 700, true],
                 [1301, 793, false], [1440, 900, false]];
  for (const [w, h, phone] of sizes) {
    const WANT = phone ? PHONE : LAPTOP;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });
    const pg = await ctx.newPage();
    await pg.goto(BASE, { waitUntil: 'networkidle' });
    await pg.evaluate(() => document.fonts.ready);
    await pg.waitForTimeout(500);
    const r = await pg.evaluate(want => want.map(([name, sel, edge, must]) => {
      const e = document.querySelector(sel);
      if (!e) return { name, must, missing: true };
      const box = e.getBoundingClientRect();
      return { name, must, edge,
               at: Math.round((edge === 'top' ? box.top : box.bottom) + scrollY),
               text: (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) };
    }), WANT);
    console.log(`\n  ${w} by ${h}, the first screen`);
    r.forEach(x => {
      if (x.missing) {
        worst++;
        console.log(`    ${x.name.padEnd(11)} MISSING, so nothing was measured`);
        return;
      }
      const ok = x.at <= h;
      if (x.must && !ok) worst++;
      console.log(`    ${x.name.padEnd(11)} ${x.edge.padEnd(6)} ${String(x.at).padStart(4)}  `
        + `${ok ? 'above the fold' : 'BELOW THE FOLD'}${x.must ? ' (required)' : ''}  "${x.text}"`);
    });
    await ctx.close();
  }

  /* the other heroes, on a laptop: each one's visual is in the screen */
  for (const [w, h] of [[1301, 793], [1440, 900]]) {
    console.log(`\n  ${w} by ${h}, the other heroes`);
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const pg = await ctx.newPage();
    for (const [page, sel] of OTHERS) {
      await pg.goto(ROOT + page, { waitUntil: 'networkidle' });
      await pg.evaluate(() => document.fonts.ready);
      await pg.waitForTimeout(400);
      const r = await pg.evaluate(s => {
        const e = document.querySelector(s);
        if (!e) return null;
        const b = e.getBoundingClientRect();
        return { top: Math.round(b.top + scrollY), bottom: Math.round(b.bottom + scrollY),
                 right: Math.round(b.right) };
      }, sel);
      if (!r) { worst++; console.log(`    ${page.padEnd(13)} MISSING ${sel}`); continue; }
      const ok = r.top <= h;
      if (!ok) worst++;
      console.log(`    ${page.padEnd(13)} ${sel.padEnd(28)} top ${String(r.top).padStart(4)}  `
        + `${ok ? 'above the fold' : 'BELOW THE FOLD'}, right edge at ${r.right}`);
    }
    await ctx.close();
  }

  await b.close();
  console.log(worst
    ? `\n  ${worst} REQUIRED THING(S) BELOW THE FOLD`
    : '\n  every first screen holds what it has to, on a phone and on a laptop');
  process.exit(worst ? 1 : 0);
})();
