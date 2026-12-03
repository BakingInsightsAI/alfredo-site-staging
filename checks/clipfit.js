/* The final list fits inside the screen it is drawn on.

   The clip ends with Alfredo's three findings inside the laptop, or
   inside a phone frame on a phone. The screen has a fixed shape and its
   height follows the width of the column it sits in, so between a
   narrow laptop and a wide one it changes by a factor of two. The list
   was laid out at one fixed size whatever that height was, so the third
   finding fell off the bottom and the screen, which hides what
   overflows it, simply cut it off.

   Nothing in the suite saw it. visible.js looks for text left at
   opacity zero, fold.js looks at the first screen of a phone, and
   pixels.js reads contrast off what IS drawn, so text that was never
   drawn is invisible to all three. Clipping is its own fault and this
   is its own check.

   For every finding, at several widths and in both frames: is its
   bottom edge inside the screen's box. Nothing may be cut off.

       node checks/clipfit.js
       ENGINE=webkit BASE=.../next/ node checks/clipfit.js             */
const { ENGINE, launch } = require('./engine.js');
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/next/';
const WIDTHS = (process.env.WIDTHS || '390,480,768,1024,1280,1440,1920').split(',').map(Number);

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

(async () => {
  const b = await launch();
  console.log(`\n  engine: ${ENGINE}`);
  for (const w of WIDTHS) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 700, hasTouch: w < 700 });
    const pg = await ctx.newPage();
    await pg.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
    await pg.waitForTimeout(600);
    /* Skip to the end: the final list is what this is about. */
    await pg.evaluate(() => { const s = [...document.querySelectorAll('button')].find((x) => /^skip$/i.test(x.textContent.trim())); if (s) s.click(); });
    await pg.waitForTimeout(900);
    const r = await pg.evaluate(() => {
      const screen = document.querySelector('.screen');
      const alf = document.querySelector('.alf');
      if (!screen || !alf) return { none: true };
      const s = screen.getBoundingClientRect();
      const rows = [...alf.querySelectorAll('.ar')].map((e) => {
        const x = e.getBoundingClientRect();
        return { t: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 30), top: x.top, bottom: x.bottom };
      });
      /* The footer line is part of the list and is cut off just as
         easily, so it counts too. */
      const foot = alf.querySelector('.afoot');
      if (foot) { const x = foot.getBoundingClientRect(); rows.push({ t: 'the footer line', top: x.top, bottom: x.bottom }); }
      const a = alf.getBoundingClientRect();
      return { screen: { top: s.top, bottom: s.bottom, h: s.height },
               alf: { top: a.top, bottom: a.bottom, h: a.height },
               /* Which frame the stylesheet chose, read from the stage
                  size it set rather than guessed from the width. */
               rows, frame: parseFloat(getComputedStyle(screen).getPropertyValue('--dw')) < 600 ? 'phone' : 'laptop' };
    });
    if (r.none) { ok(false, `${String(w).padStart(4)}px  there is no clip on the page at all`); continue; }
    const over = r.rows.filter((x) => x.bottom > r.screen.bottom + 1)
                       .map((x) => `"${x.t}" ends ${Math.round(x.bottom - r.screen.bottom)}px past the screen`);
    ok(over.length === 0,
       `${String(w).padStart(4)}px  ${r.frame} frame, screen ${Math.round(r.screen.h)}px tall, ${r.rows.length} thing(s) in the list, all inside${over.length ? ', BUT ' + over.slice(0, 3).join(' | ') : ''}`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `\n  ${bad} WIDTH(S) WHERE THE LIST IS CUT OFF` : '\n  the final list fits inside the screen at every width, in both frames');
  process.exit(bad ? 1 : 0);
})();
