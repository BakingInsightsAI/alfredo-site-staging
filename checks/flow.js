/* The trial, driven the way a person drives it, at both sizes and under
   both motion settings.

   Open a card, press Try this, keep the date it suggests, see the
   answer, file it, find the row on the track record, then follow "See
   more details" and land on the right chapter.

   It uses real pointer presses, not dispatched events, and it never
   reaches past the interface: everything it asserts is something a
   visitor could see. Running it again with reduced motion on is the
   point of it, because that is the path where an animation that never
   resolves would otherwise leave a card stuck half open and no check
   would say so.

       node checks/flow.js
       BASE=http://127.0.0.1:8806/alfredo-site-staging/next/ node checks/flow.js
*/
const { chromium } = require('playwright');
const EXE = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/next/';

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });

  for (const motion of ['no-preference', 'reduce']) {
    for (const [w, h] of [[390, 700], [1440, 900]]) {
      console.log(`\n  ${w} by ${h}, reduced motion ${motion}`);
      const ctx = await b.newContext({
        viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: w < 900,
        deviceScaleFactor: 1, reducedMotion: motion,
      });
      const pg = await ctx.newPage();
      const errs = [];
      pg.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
      const r = await pg.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
      if (!r || r.status() !== 200) { console.log(`    CANNOT READ ${BASE}index.html`); process.exit(1); }
      await pg.waitForTimeout(700);

      // the first card is open before anything is pressed
      const start = await pg.evaluate(() => ({
        open: [...document.querySelectorAll('.acard-head')].filter((x) => x.getAttribute('aria-expanded') === 'true').length,
        title: (document.querySelector('.acard-head[aria-expanded="true"] .acard-title') || {}).textContent,
      }));
      ok(start.open === 1, `one suggestion is open on arrival: "${start.title}"`);

      // open the second one, with a real press
      await pg.locator('.acard-head').nth(1).click();
      await pg.waitForTimeout(350);
      const opened = await pg.evaluate(() => ({
        open: [...document.querySelectorAll('.acard-head')].filter((x) => x.getAttribute('aria-expanded') === 'true').length,
        shown: [...document.querySelectorAll('.acard-body')].filter((x) => !x.hidden).length,
        which: (document.querySelector('.acard-head[aria-expanded="true"] .acard-title') || {}).textContent,
      }));
      ok(opened.open === 1 && opened.shown === 1, `pressing another opens it, and only it: "${opened.which}"`);

      // Try this, keep the suggested date, see the answer
      await pg.locator('.acard-body:not([hidden]) [data-try]').click();
      await pg.waitForTimeout(350);
      const dated = await pg.evaluate(() => {
        const d = document.querySelector('.acard-body:not([hidden]) .acard-date');
        const step = document.querySelector('.acard-body:not([hidden]) .acard-step:not([hidden])');
        return { step: step.getAttribute('data-step'), value: d.value, min: d.min };
      });
      ok(dated.step === 'date', 'Try this moves to the date step');
      ok(!!dated.value && dated.value >= dated.min,
         `with a date the owner can change, never in the past (${dated.value}, min ${dated.min})`);

      await pg.locator('.acard-body:not([hidden]) [data-skip]').click();
      await pg.waitForTimeout(400);
      const answered = await pg.evaluate(() => {
        const step = document.querySelector('.acard-body:not([hidden]) .acard-step:not([hidden])');
        const a = step.querySelector('.acard-answer');
        return { step: step.getAttribute('data-step'), answer: a && a.textContent,
                 action: a && a.getAttribute('data-action'),
                 said: document.getElementById('appStatus').textContent };
      });
      ok(answered.step === 'answer', `and the answer is shown: "${answered.answer}"`);
      ok(answered.said === answered.answer, 'and announced in the live region');

      // file it
      const before = await pg.evaluate(() => document.querySelectorAll('#homeRecord .ledger-row-v9').length);
      await pg.locator('.acard-body:not([hidden]) [data-torecord]').click();
      await pg.waitForTimeout(700);
      const after = await pg.evaluate(() => {
        const rows = [...document.querySelectorAll('#homeRecord .ledger-row-v9')];
        const pane = document.querySelector('.apppanel:not([hidden])');
        return { count: rows.length, pane: pane.id,
                 top: rows[0] ? rows[0].querySelector('.ledger-action').textContent.trim() : null,
                 said: document.getElementById('appStatus').textContent };
      });
      ok(after.count === before + 1, `filing adds a row (${before} then ${after.count})`);
      ok(after.pane === 'panel-record', `and the track record is showing (${after.pane})`);
      ok(after.top === answered.action, `with the trial at the top: "${after.top}"`);
      ok(/track record/.test(after.said), `and announced: "${after.said}"`);

      /* And "See more details" lands on the right chapter. A card that
         has just been filed is sitting on its answer step, where there
         is no such link, so this opens one that has not been used. */
      await pg.locator('.appnav-btn').first().click();
      await pg.waitForTimeout(300);
      await pg.locator('.acard-head').nth(3).click();
      await pg.waitForTimeout(350);
      const href = await pg.evaluate(() => {
        const step = document.querySelector('.acard-body:not([hidden]) .acard-step:not([hidden])');
        if (!step || step.getAttribute('data-step') !== 'detail') {
          throw new Error('the card opened on its ' + (step && step.getAttribute('data-step')) + ' step, not its detail');
        }
        return step.querySelector('a.small-button').getAttribute('href');
      });
      await pg.goto(BASE + href, { waitUntil: 'networkidle' });
      await pg.waitForTimeout(700);
      const landed = await pg.evaluate((h) => {
        const id = h.split('#')[1];
        const showing = [...document.querySelectorAll('.chapter')].filter((c) => !c.hidden);
        const tab = document.querySelector('.chapter-tab[aria-selected="true"]');
        return { want: id, got: showing[0] ? showing[0].id : null, n: showing.length,
                 tab: tab ? tab.textContent.trim() : null };
      }, href);
      ok(landed.n === 1 && landed.got === landed.want,
         `"See more details" (${href}) opens "${landed.tab}"`);

      ok(errs.length === 0, `no script errors${errs.length ? ': ' + errs.join(' | ') : ''}`);
      await ctx.close();
    }
  }

  await b.close();
  console.log(bad ? `\n  ${bad} STEP(S) OF THE TRIAL DO NOT WORK` : '\n  the whole trial works, at both sizes, with motion on and off');
  process.exit(bad ? 1 : 0);
})();
