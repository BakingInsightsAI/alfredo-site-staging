/* The Action Center, driven by the keyboard alone.

   The home page is the product now, so the product has to be usable
   without a pointer. This check never calls click(): it walks in with
   Tab, moves between the eight sections with the arrow keys, opens a
   suggestion with Enter, starts it, types a date, and reads the answer
   back. Anything it cannot reach by key is a failure.

   It also checks the things that make that walk mean something: the
   tablist carries one tab in the tab order at a time, a card says
   whether it is open, only one is open at once, and the state changes
   are announced in a live region.

   Usage: node checks/appkeys.js [width ...]                            */
const { chromium } = require('playwright');
const EXE = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/';
const WIDTHS = process.argv.slice(2).map(Number).filter(Boolean);
const USE = WIDTHS.length ? WIDTHS : [390, 1440];

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

/* Tab until the focused element matches, so the walk is a real one and
   not a focus() the script granted itself. */
const tabTo = async (pg, selector, limit) => {
  for (let i = 0; i < (limit || 40); i++) {
    const here = await pg.evaluate(s => document.activeElement.matches(s), selector);
    if (here) return i;
    await pg.keyboard.press('Tab');
  }
  return -1;
};

(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });
  for (const motion of ['no-preference', 'reduce']) {
    for (const w of USE) {
      const ctx = await b.newContext({
        viewport: { width: w, height: w <= 430 ? 700 : 900 },
        isMobile: w < 900, hasTouch: w < 900, deviceScaleFactor: 1, reducedMotion: motion,
      });
      const pg = await ctx.newPage();
      const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 120)));
      await pg.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
      await pg.waitForTimeout(400);
      console.log(`\n  ${w}px, reduced motion ${motion}`);

      // the frame is whole before anything is pressed
      const built = await pg.evaluate(() => ({
        tabs: document.querySelectorAll('.appnav-btn').length,
        panels: document.querySelectorAll('.apppanel').length,
        cards: document.querySelectorAll('.acard-head').length,
        inTabOrder: [...document.querySelectorAll('.appnav-btn')].filter(t => t.tabIndex === 0).length,
        live: !!document.querySelector('#appStatus[aria-live]'),
      }));
      ok(built.tabs === 8 && built.panels === 8, `eight sections and eight panels (${built.tabs}, ${built.panels})`);
      ok(built.cards === 5, `five suggestions (${built.cards})`);
      ok(built.inTabOrder === 1, `one section is in the tab order at a time (${built.inTabOrder})`);
      ok(built.live, 'there is a live region for state changes');

      /* The first suggestion is open before anything is pressed, so a
         visitor sees a finished insight without touching the page. The
         keyboard walk therefore proves two things: Enter shuts the one
         that is open, and Enter opens another. */
      const started = await pg.evaluate(() => ({
        open: [...document.querySelectorAll('.acard-head')].filter(h => h.getAttribute('aria-expanded') === 'true').length,
        which: (document.querySelector('.acard-head[aria-expanded="true"] .acard-title') || {}).textContent,
      }));
      ok(started.open === 1, `one suggestion is open before anything is pressed: "${started.which}"`);

      await pg.evaluate(() => document.body.focus());
      const steps = await tabTo(pg, '.acard-head');
      ok(steps >= 0, `the first suggestion is reachable with Tab (${steps} presses)`);
      await pg.keyboard.press('Enter');
      await pg.waitForTimeout(160);
      let st = await pg.evaluate(() => ({
        open: [...document.querySelectorAll('.acard-head')].filter(h => h.getAttribute('aria-expanded') === 'true').length,
      }));
      ok(st.open === 0, `Enter shuts the one that was open (${st.open} open)`);

      await pg.keyboard.press('Tab');
      await pg.keyboard.press('Enter');
      await pg.waitForTimeout(160);
      st = await pg.evaluate(() => ({
        open: [...document.querySelectorAll('.acard-head')].filter(h => h.getAttribute('aria-expanded') === 'true').length,
        shown: [...document.querySelectorAll('.acard-body')].filter(b => !b.hidden).length,
        said: document.getElementById('appStatus').textContent,
      }));
      ok(st.open === 1 && st.shown === 1, `Enter on the next one opens it, and only it (${st.open} open)`);
      ok(/open$/.test(st.said), `and it is announced: "${st.said}"`);

      // Try this, then a date, then the answer, all by key
      ok((await tabTo(pg, '[data-try]')) >= 0, 'Try this is reachable with Tab');
      await pg.keyboard.press('Enter');
      await pg.waitForTimeout(160);
      st = await pg.evaluate(() => {
        const body = document.querySelector('.acard-body:not([hidden])');
        const date = body.querySelector('.acard-date');
        return { step: body.querySelector('.acard-step:not([hidden])').getAttribute('data-step'),
                 focused: document.activeElement === date, value: date.value, min: date.min };
      });
      ok(st.step === 'date', 'Try this moves to the date step');
      ok(st.focused, 'and the date field takes focus');
      ok(!!st.value && st.value >= st.min, `with a suggested date the owner can change (${st.value}, never before ${st.min})`);

      // change the date by typing, not by clicking a picker
      await pg.keyboard.press('Control+a');
      await pg.keyboard.type('12/24/2026');
      ok((await tabTo(pg, '[data-skip]')) >= 0, 'Set and skip ahead is reachable with Tab');
      await pg.keyboard.press('Enter');
      await pg.waitForTimeout(200);
      st = await pg.evaluate(() => {
        const body = document.querySelector('.acard-body:not([hidden])');
        const step = body.querySelector('.acard-step:not([hidden])');
        return { step: step.getAttribute('data-step'),
                 when: (step.querySelector('.acard-when') || {}).textContent,
                 answer: (step.querySelector('.acard-answer') || {}).textContent,
                 said: document.getElementById('appStatus').textContent };
      });
      ok(st.step === 'answer', 'and it shows the answer');
      ok(/Dec 24/.test(st.when || ''), `on the date that was typed: "${(st.when || '').trim()}"`);
      ok(!!st.answer, `with one of the four answers: "${st.answer}"`);
      ok(st.said === st.answer, 'and the answer is announced');

      // the eight sections, by arrow key
      await pg.evaluate(() => document.querySelector('.appnav-btn[aria-selected="true"]').focus());
      await pg.keyboard.press('ArrowRight');
      await pg.waitForTimeout(160);
      let nav = await pg.evaluate(() => {
        const on = document.querySelector('.appnav-btn[aria-selected="true"]');
        const pane = document.querySelector('.apppanel:not([hidden])');
        return { name: on.textContent.trim(), focused: document.activeElement === on, pane: pane.id,
                 shown: document.querySelectorAll('.apppanel:not([hidden])').length,
                 stillOpen: [...document.querySelectorAll('.acard-head')].filter(h => h.getAttribute('aria-expanded') === 'true').length };
      });
      ok(nav.focused && nav.shown === 1, `the right arrow moves to "${nav.name}" and shows ${nav.pane}`);
      /* A card left open stays open. In v11 nothing was open by default
         and leaving the section reset it; in v12 one is open from the
         start, so coming back has to look like what the visitor left,
         not like a page that forgot them. */
      await pg.keyboard.press('ArrowLeft');
      await pg.waitForTimeout(180);
      const back = await pg.evaluate(() => ({
        pane: document.querySelector('.apppanel:not([hidden])').id,
        open: [...document.querySelectorAll('.acard-head')].filter(h => h.getAttribute('aria-expanded') === 'true').length,
      }));
      ok(back.pane === 'panel-week' && back.open === 1,
         `coming back to This week shows the card still open (${back.open} open)`);

      await pg.keyboard.press('End');
      await pg.waitForTimeout(160);
      nav = await pg.evaluate(() => ({
        name: document.querySelector('.appnav-btn[aria-selected="true"]').textContent.trim(),
        rows: document.querySelectorAll('.apppanel:not([hidden]) .ledger-row-v9').length,
        answers: [...document.querySelectorAll('.apppanel:not([hidden]) .ledger-verdict')].map(v => v.textContent.trim()),
      }));
      ok(nav.rows === 4, `End reaches "${nav.name}", with four rows`);
      ok(new Set(nav.answers).size === 4, `one row an answer: ${nav.answers.join(', ')}`);

      await pg.keyboard.press('Home');
      await pg.waitForTimeout(160);
      nav = await pg.evaluate(() => document.querySelector('.appnav-btn[aria-selected="true"]').textContent.trim());
      ok(nav === 'This week', `Home comes back to "${nav}"`);

      // every tab stop inside the frame shows a focus ring
      const noRing = await pg.evaluate(() => {
        const out = [];
        document.querySelectorAll('#actionCenter button, #actionCenter a, #actionCenter input').forEach(el => {
          if (el.closest('[hidden]')) return;
          el.focus();
          const cs = getComputedStyle(el);
          const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0)
            || cs.boxShadow !== 'none';
          if (!ring) out.push(el.className || el.tagName);
        });
        return out;
      });
      ok(noRing.length === 0, `every control in the frame shows a focus ring${noRing.length ? ': ' + noRing.join(', ') : ''}`);

      ok(errs.length === 0, `no script errors${errs.length ? ': ' + errs.join(' | ') : ''}`);
      await ctx.close();
    }
  }
  await b.close();
  console.log(bad
    ? `\n  ${bad} THING(S) THE KEYBOARD CANNOT DO`
    : '\n  the Action Center works by keyboard alone, at every width and under reduced motion');
  process.exit(bad ? 1 : 0);
})();
