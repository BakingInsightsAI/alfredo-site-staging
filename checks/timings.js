/* How long the island's motion actually takes, measured in the browser.

   checks/motion.js reads transition and animation durations off the
   computed styles, which is the whole truth for CSS and none of it for
   an island: Motion drives transform, opacity and height from
   JavaScript, and a stylesheet sweep cannot see any of it. The
   durations were declared in one object at the top of the component
   and nothing checked them. Declared is not checked.

   This measures them. For each interaction it arms a sampler inside
   the page, fires the interaction, and watches one property every
   frame until it has been still for a tenth of a second.

   Two numbers come back, because they answer different questions. The
   delay is how long after the press anything started moving: the light
   on a filed row goes out 1.7 seconds after the row lands, and a
   sampler that gave up after a tenth of a second of stillness reported
   that as nothing moving at all. The duration is how long the movement
   itself took, and that is what the ceiling is about.

   Each interaction has a band, not just a ceiling. A ceiling alone
   cannot tell a fast animation from a missing one: before this run the
   card opening reported 0ms and passed, because the body was toggled
   with the hidden attribute and never animated at all. A floor turns
   that into the failure it is.

   The ceiling is the brief's: nothing over 320ms. The arrivals allowed
   to run longer are named below with a reason each, and printed on
   every run, so an exception cannot be added quietly.

   With reduced motion on, every one of them must be instant. Two
   frames of slack, because "instant" still has to be painted.

       node checks/timings.js
       BASE=http://127.0.0.1:8806/alfredo-site-staging/next/ node checks/timings.js
*/
const { chromium } = require('playwright');
const EXE = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/next/';
const CEILING = 320;
const INSTANT = 34;          // two frames at 60Hz
/* One frame of slack against the ceiling, and only against the ceiling.
   The sampler can only see a change on a frame boundary, and headless
   Chromium here paints at about 30 frames a second, not 60: the gaps
   between samples in a trace of the filing run are 30 to 50ms. So a
   320ms animation measures anywhere from about 310 to about 345ms from
   the same build on the same machine. Without this the row arriving
   failed at 1440 and passed at 390, for no reason but where the frames
   happened to fall. */
const SLACK = 34;

/* What each interaction is declared to take, and so the band it has to
   land in. The floor is half the declared duration: enough slack for a
   frame boundary and a slow machine, tight enough that an interaction
   with no animation at all cannot pass. */
const BAND = {
  'press':                 [50,  CEILING, 'section 3.1: a button squeezes to 0.98 over 100ms'],
  'hover a button':        [50,  CEILING, 'section 2: a button brightens over 150ms'],
  'hover a card':          [50,  CEILING, 'section 2: a card brightens over the same 150ms'],
  'open a suggestion':     [100, CEILING, 'section 3.2: the body grows to its height over 200 to 250ms'],
  'change section':        [100, CEILING, 'section 2: a tab changes state over 150ms'],
  'the row arriving':      [160, CEILING, 'section 3.5: the answer flies to the record over 320ms'],
  'the filed row settling': [600, 1400,   'section 4.3: the row lands lit and the light goes out over 1.2s'],
  'the load sequence':     [150, 600,    'the frame settles from rotateX 6 and cards 1 to 4 stagger in, transform only, once per page load'],
};
/* Anything above 320ms is an exception and has to be named here. */
const LONGER = Object.entries(BAND).filter(([, v]) => v[1] > CEILING);

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

/* Runs in the page. Every sampler is armed BEFORE the trigger fires,
   which is the whole point of measuring them together: the earlier
   version ran one evaluate per sampler, so the row's arrival was armed
   after the press that caused it had already finished, and 320ms of
   movement was reported as 16ms. */
const WATCH = `async ({ specs, how, maxMs }) => {
  /* The element is looked up every frame, never held. A row filed onto
     the track record is a NEW node inserted above the old first one,
     so a handle taken at the start watches the wrong row. */
  const read = (sel, prop) => {
    const el = document.querySelector(sel);
    if (!el) return 'gone';
    const b = el.getBoundingClientRect();
    return prop === 'box' ? Math.round(b.height) + 'x' + Math.round(b.top) : getComputedStyle(el)[prop];
  };
  for (const s of specs) {
    if (!document.querySelector(s.sel)) return { error: 'no element matches ' + s.sel };
  }
  /* How long a property has to sit still before the movement counts as
     over. A tenth of a second suits a 100 to 320ms animation. It does
     not suit a slow one that leaves on an ease-in curve: the 1.2s fade
     on a filed row spends its first 135ms changing by less than the
     third decimal of an alpha, and a sampler that gave up after 110ms
     of that reported the whole fade as 0ms of movement. */
  const st = specs.map(s => ({ sel: s.sel, prop: s.prop, name: s.name, still: s.still || 110,
                               last: read(s.sel, s.prop), first: 0, lastc: 0, done: false }));

  const target = how.on ? document.querySelector(how.on) : null;
  if (how.kind === 'click') target.click();
  else if (how.kind === 'pointerdown') {
    target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, isPrimary: true }));
  }
  /* kind "none": the caller moves a real pointer, because a dispatched
     pointerover does not make the CSS :hover state true. Dispatching
     one reported 0ms on every run, which is what a check measuring
     nothing looks like. */

  const t0 = performance.now();
  return await new Promise((resolve) => {
    const tick = () => {
      const now = performance.now();
      st.forEach(s => {
        if (s.done) return;
        const v = read(s.sel, s.prop);
        if (v !== s.last) { s.last = v; if (!s.first) s.first = now; s.lastc = now; }
        if (s.first && now - s.lastc > s.still) s.done = true;
      });
      if (st.every(s => s.done) || now - t0 > maxMs) {
        resolve({ out: st.map(s => ({
          name: s.name,
          ms: s.first ? Math.round(s.lastc - s.first) : 0,
          delay: s.first ? Math.round(s.first - t0) : 0,
          moved: !!s.first,
        })) });
      } else { requestAnimationFrame(tick); }
    };
    requestAnimationFrame(tick);
  });
}`;

(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });

  console.log('\n  THE ARRIVALS THAT MAY RUN LONGER, EACH ON PURPOSE');
  LONGER.forEach(([k, v]) => console.log(`    up to ${v[1]}ms  ${k}  (${v[2]})`));

  for (const motion of ['no-preference', 'reduce']) {
    for (const [w, h] of [[390, 700], [1440, 900]]) {
      console.log(`\n  ${w} by ${h}, reduced motion ${motion}`);
      const ctx = await b.newContext({
        viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: w < 900,
        deviceScaleFactor: 1, reducedMotion: motion,
      });
      const pg = await ctx.newPage();

      /* The load sequence has to be watched from before the page runs,
         not after it has settled, so the sampler is planted in the
         document rather than armed around a tap. It records the frame
         and the last staggered card, and the sequence is the span from
         the first of them to move to the last of them to stop. */
      await pg.addInitScript(`
        window.__seq = [];
        (function () {
          const t0 = performance.now();
          const watch = [['frame', '.appwin'], ['card4', '.acards > li:nth-child(4)']];
          const seen = {};
          const tick = () => {
            watch.forEach(([k, sel]) => {
              const el = document.querySelector(sel);
              if (!el) return;
              const t = getComputedStyle(el).transform;
              if (seen[k] !== t) { seen[k] = t; window.__seq.push([k, performance.now(), t]); }
            });
            if (performance.now() - t0 < 3000) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        })();
      `);

      const r = await pg.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
      if (!r || r.status() !== 200) {
        console.log(`  CANNOT READ ${BASE}index.html: HTTP ${r ? r.status() : 'no response'}`);
        process.exit(1);
      }
      await pg.waitForTimeout(2400);          // past the load sequence and the newest card


      /* Every interaction below is one the brief says is animated, so
         "nothing moved" is a failure, not a pass. */
      const judge = (m) => {
        const band = BAND[m.name];
        if (motion === 'reduce') {
          ok(m.ms <= INSTANT,
             `${m.name.padEnd(24)} ${String(m.ms).padStart(4)}ms, and must be instant (${INSTANT}ms of slack)`);
        } else if (!m.moved) {
          ok(false, `${m.name.padEnd(24)} NOTHING MOVED, so there is no animation here to measure`);
        } else {
          ok(m.ms >= band[0] && m.ms <= band[1] + SLACK,
             `${m.name.padEnd(24)} ${String(m.ms).padStart(4)}ms, wanted ${band[0]} to ${band[1]}ms`
             + (m.ms > band[1] ? ` (inside the ${SLACK}ms of sampling slack)` : '')
             + (m.delay > 40 ? `, starting ${m.delay}ms after ${m.from || 'the press'}` : ''));
        }
      };
      const run = async (args) => {
        const got = await pg.evaluate(eval('(' + WATCH + ')'), { maxMs: 2500, ...args });
        if (got.error) { ok(false, `${args.specs[0].name.padEnd(24)} ${got.error}`); return; }
        if (process.env.RAW) console.log("      RAW " + JSON.stringify(got.out));
        got.out.forEach(judge);
      };

      /* The first reading of each element is its starting value, not a
         change, so the movement is everything after the first reading
         of whichever moved first. */
      {
        const seq = await pg.evaluate(() => window.__seq);
        const firstOf = {};
        const moves = seq.filter(([k, t]) => { if (firstOf[k] === undefined) { firstOf[k] = t; return false; } return true; });
        const m = moves.length
          ? { name: 'the load sequence', moved: true,
              from: 'the page started', ms: Math.round(moves[moves.length - 1][1] - moves[0][1]),
              delay: Math.round(moves[0][1]) }
          : { name: 'the load sequence', moved: false, ms: 0, delay: 0 };
        judge(m);
      }

      // press: a button squeezes and comes back
      await run({ specs: [{ name: 'press', sel: '.acard-body:not([hidden]) [data-try]', prop: 'transform' }],
                  how: { kind: 'pointerdown', on: '.acard-body:not([hidden]) [data-try]' } });
      await pg.mouse.up().catch(() => {});

      /* hover: a card's border brightens. The sampler is armed, then a
         real pointer is moved onto the card. */
      /* Hover, measured on a button.

         The card's own border does brighten on hover, but instantly:
         .acard is not in the stylesheet's transition list, so there is
         no eased cue on it to time, here or on the site this was
         ported from. The 150ms hover token covers the buttons, which
         are in that list, so that is what gets measured. Changing the
         card rule would mean editing the site's stylesheet, which this
         work does not do.

         The pointer can only hover what is in the viewport, so the
         button is scrolled to first: without that the move landed on
         empty page below the fold at 1440 and the cue read as missing.
      */
      const HOVER = '.acard-body:not([hidden]) [data-try]';
      await pg.locator(HOVER).first().scrollIntoViewIfNeeded();
      await pg.waitForTimeout(120);
      const box = await pg.evaluate((sel) => {
        const r = document.querySelector(sel).getBoundingClientRect();
        return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
      }, HOVER);
      await pg.mouse.move(0, 0);
      const armed = pg.evaluate(eval('(' + WATCH + ')'),
        { specs: [{ name: 'hover a button', sel: HOVER, prop: 'borderColor' }],
          how: { kind: 'none' }, maxMs: 2000 });
      await pg.mouse.move(box.x, box.y);
      const hv = (await armed).out[0];
      /* The hover cue sits inside @media (hover: hover) and (pointer:
         fine) on purpose, so on a touch phone nothing moving IS the
         right answer, and the check says so rather than failing it. */
      if (w < 900) ok(!hv.moved, `${'hover a button'.padEnd(24)} nothing, which is right: this width has no fine pointer`);
      else judge(hv);

      /* And the card's own border, which has to ease like the button's.
         A CLOSED card: an open one already carries the lit border that
         hover brightens to, so hovering it changes nothing. */
      const HOVERCARD = '.acard:not(.is-first)';
      await pg.locator(HOVERCARD).first().scrollIntoViewIfNeeded();
      await pg.waitForTimeout(120);
      const cbox = await pg.evaluate((sel) => {
        const r = document.querySelector(sel).getBoundingClientRect();
        return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
      }, HOVERCARD);
      await pg.mouse.move(0, 0);
      const armedCard = pg.evaluate(eval('(' + WATCH + ')'),
        { specs: [{ name: 'hover a card', sel: HOVERCARD, prop: 'borderColor' }],
          how: { kind: 'none' }, maxMs: 2000 });
      await pg.mouse.move(cbox.x, cbox.y);
      const hc = (await armedCard).out[0];
      if (w < 900) ok(!hc.moved, `${'hover a card'.padEnd(24)} nothing, which is right: this width has no fine pointer`);
      else judge(hc);
      await pg.mouse.move(0, 0);

      // open: a suggestion grows to its height
      await run({ specs: [{ name: 'open a suggestion', sel: '.acard:not(.is-first) .acard-body', prop: 'box' }],
                  how: { kind: 'click', on: '.acard-head[aria-expanded="false"]' } });

      /* The section change: the tab's own state, not the panel's box.
         The panel swaps in one frame and always has, here and on the
         site it was ported from, so measuring the panel measured an
         instant swap and called it a missing animation. What the 150ms
         token actually covers is the tab going from muted to selected,
         and that is a real transition on a stable element. */
      await run({ specs: [{ name: 'change section', sel: '.appnav-btn:nth-of-type(2)', prop: 'backgroundColor' }],
                  how: { kind: 'click', on: '.appnav-btn:nth-of-type(2)' } });

      /* The filing flight, and the light going out on the row it lands
         as. Both are started by the same press, so both samplers are
         armed before it, and the one that is still waiting 1.7 seconds
         later keeps watching. */
      await pg.evaluate(() => document.querySelectorAll('.appnav-btn')[0].click());
      await pg.waitForTimeout(320);
      await pg.evaluate(() => {
        if (!document.querySelector('.acard-head[aria-expanded="true"]')) document.querySelector('.acard-head').click();
      });
      await pg.waitForTimeout(320);
      await pg.locator('.acard-body:not([hidden]) [data-try]').click();
      await pg.waitForTimeout(260);
      await pg.locator('.acard-body:not([hidden]) [data-skip]').click();
      await pg.waitForTimeout(320);
      /* The row is what to watch, not the list's box: the list changes
         size the instant the row is inserted and then stops, which
         reported 9ms however long the row itself took to arrive. */
      await run({
        specs: [{ name: 'the row arriving', sel: '#homeRecord .ledger-row-v9', prop: 'opacity' },
                { name: 'the filed row settling', sel: '#homeRecord .ledger-row-v9',
                  prop: 'backgroundColor', still: 320 }],
        how: { kind: 'click', on: '.acard-body:not([hidden]) [data-torecord]' },
        maxMs: 4200,
      });

      await ctx.close();
    }
  }
  await b.close();
  console.log(bad ? `\n  ${bad} TIMING(S) OUTSIDE THEIR BAND` : '\n  every measured timing lands in its band');
  process.exit(bad ? 1 : 0);
})();
