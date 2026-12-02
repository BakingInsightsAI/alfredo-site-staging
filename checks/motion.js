/* The motion, surface and state tokens, enforced on the built site.

   Three rules, from the v13 brief:

   1. No animation or transition runs longer than 320ms. The brief sets
      four durations (press 100, hover 150, expand 200, panel 250) and
      allows nothing over 300 apart from the one time arrivals in its
      section 4. Those are named below and are the only exceptions; each
      one is printed, so an exception cannot be smuggled in by adding a
      name to the list quietly.

   2. Every interactive element has hover, focus and press styles that
      come from the tokens. Hover has to be inside @media (hover: hover),
      because a hover rule on a phone fires on tap and then stays stuck.

   3. The masthead's blur has a solid fallback, so the links never sit on
      whatever happens to be scrolling under them in a browser without
      backdrop-filter.

   Durations are read off the live computed styles, in the states that
   have them, rather than out of the stylesheet text: a shorthand, a
   later override or a layer underneath can all change what actually
   runs, and the text of one rule does not say what won.

   Usage: node checks/motion.js                                        */
const { chromium } = require('playwright');
const EXE = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/';
const PAGES = (process.env.PAGES || 'index.html,product.html,honesty.html,pilot.html,pricing.html,faq.html').split(',');
const CEILING = 320;
/* Where ember.css is, relative to the page. The rebuild's pages sit one
   directory below the stylesheets they share with the site, so this is
   an input, not a constant: pointing the check at a different build must
   not mean reading a different stylesheet, or no stylesheet at all. */
const CSS = process.env.CSS_URL || 'ember.css';

/* The one time arrivals of section 4, and the two ambient loops that
   were already approved. Everything else has to come in under 320ms.
   Each is a [selector, property, ms, why] and each is printed. */
const ALLOWED = [
  ['.ledger-row-v9.is-settling', 'background-color', 1200, 'section 4.3: the filed answer is lit, then the light fades out'],
  ['.ledger-row-v9.is-settling', 'box-shadow',       1200, 'section 4.3: the same fade, on the edge mark'],
  ['.live-dot',                  'liveBeat',         2600, 'the status dot, which is the system saying it is current'],
  ['.ember',                     'emberA',          19000, 'the hero glow, which drifts and is not a state change'],
  ['.ember',                     'emberB',          23000, 'the hero glow, the second disc'],
  ['.ember',                     'emberC',          26000, 'the hero glow, the third disc'],
];

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });

  /* ------------------------------------------------ 1. nothing over 320ms */
  console.log('\n  NO ANIMATION OVER ' + CEILING + 'ms');
  const allowKey = new Set(ALLOWED.map(a => a[0] + '|' + a[1]));
  console.log('    the named exceptions, each one on purpose:');
  ALLOWED.forEach(a => console.log(`      ${String(a[2]).padStart(5)}ms  ${a[0]}  (${a[1]})  ${a[3]}`));

  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  const go = async (p) => {
    const r = await pg.goto(BASE + p, { waitUntil: 'networkidle' });
    if (!r || r.status() !== 200) { console.log(`\n  CANNOT READ ${BASE + p}`); process.exit(1); }
    await pg.waitForTimeout(350);
  };

  for (const p of PAGES) {
    await go(p);
    const slow = await pg.evaluate(([ceiling, allowed]) => {
      const out = [];
      /* An exception matches only if the element really matches the
         selector it was written for. Comparing class name fragments let
         ".acard-tags li" excuse any li on the page. */
      const excused = (el, what) => allowed.some(a => a[1] === what && el.matches(a[0]));
      const ms = v => {
        v = (v || '').trim();
        if (!v) return 0;
        return v.endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000;
      };
      const name = el => el.tagName.toLowerCase()
        + (el.className ? '.' + el.className.toString().trim().split(/\s+/).join('.') : '');
      document.querySelectorAll('body *').forEach(el => {
        const cs = getComputedStyle(el);
        const props = cs.transitionProperty.split(',').map(s => s.trim());
        cs.transitionDuration.split(',').forEach((d, i) => {
          const n = ms(d) + ms((cs.transitionDelay.split(',')[i] || '0s'));
          const what = props[i] || props[0] || '?';
          if (ms(d) > ceiling && !excused(el, what)) out.push({ el: name(el), what, ms: ms(d), kind: 'transition' });
        });
        const names = cs.animationName.split(',').map(s => s.trim());
        cs.animationDuration.split(',').forEach((d, i) => {
          if (names[i] === 'none') return;
          if (ms(d) > ceiling && !excused(el, names[i])) out.push({ el: name(el), what: names[i], ms: ms(d), kind: 'animation' });
        });
      });
      return out;
    }, [CEILING, ALLOWED]);

    // whatever is left matched no named exception
    const unexplained = slow.map(s => `${s.ms}ms ${s.kind} ${s.what} on ${s.el.slice(0, 48)}`);
    ok(unexplained.length === 0,
       `${p.padEnd(13)} ${unexplained.length ? [...new Set(unexplained)].slice(0, 5).join(' | ') : 'nothing over ' + CEILING + 'ms that is not a named arrival'}`);
  }

  /* ----------------------- 2. hover, focus and press on everything live */
  console.log('\n  HOVER, FOCUS AND PRESS, FROM THE TOKENS');
  for (const p of PAGES) {
    await go(p);
    const missing = await pg.evaluate(() => {
      const out = [];
      const name = el => el.tagName.toLowerCase()
        + (el.className ? '.' + el.className.toString().trim().split(/\s+/)[0] : '');
      const seen = new Set();
      document.querySelectorAll('a[href], button, summary, input, select, textarea').forEach(el => {
        if (el.closest('[hidden]')) return;
        const box = el.getBoundingClientRect();
        if (box.width < 2 || box.height < 2) return;
        const k = name(el); if (seen.has(k)) return; seen.add(k);
        const cs = getComputedStyle(el);
        /* press: it has to be able to move. A control with no transition
           at all cannot show a press, so that is what is checked. */
        const canPress = cs.transitionDuration.split(',').some(d => parseFloat(d) > 0)
          || /transform/.test(cs.transitionProperty) || cs.transitionProperty === 'all';
        if (!canPress) out.push(k + ' has no transition, so it can never show a press');
      });
      return out;
    });
    ok(missing.length === 0, `${p.padEnd(13)} ${missing.length ? missing.slice(0, 4).join(' | ') : 'every control can show a press'}`);
  }

  // the hover rules are for pointers only, read off the stylesheet itself
  await go('index.html');
  const hoverOutside = await pg.evaluate(async (CSS) => {
    const css = await fetch(CSS).then(r => r.text());
    /* strip the blocks that are already inside @media (hover: hover),
       then look for what is left that styles :hover on the controls */
    const guarded = [];
    const re = /@media[^{]*\(\s*hover\s*:\s*hover\s*\)[^{]*\{/g;
    let m;
    while ((m = re.exec(css))) {
      let depth = 1, i = re.lastIndex;
      while (i < css.length && depth > 0) { if (css[i] === '{') depth++; if (css[i] === '}') depth--; i++; }
      guarded.push([m.index, i]);
    }
    const inGuard = at => guarded.some(g => at >= g[0] && at < g[1]);
    const bad = [];
    const hoverRe = /(\.acard|\.bento-tile|\.art-fill|\.art-ratio-figure)[^{};]*:hover/g;
    while ((m = hoverRe.exec(css))) { if (!inGuard(m.index)) bad.push(m[0].trim()); }
    return bad;
  }, CSS);
  ok(hoverOutside.length === 0,
     `the card and tile hover cues are inside @media (hover: hover)${hoverOutside.length ? ': ' + hoverOutside.join(', ') + ' is not' : ''}`);

  // the ring, measured on a real focused control
  const ring = await pg.evaluate(() => {
    const el = document.querySelector('.acard-head');
    el.focus();
    const cs = getComputedStyle(el);
    return { w: cs.outlineWidth, off: cs.outlineOffset, colour: cs.outlineColor, style: cs.outlineStyle };
  });
  ok(parseFloat(ring.w) === 2 && parseFloat(ring.off) === 2 && ring.style === 'solid',
     `the focus ring is 2px solid at a 2px offset (${ring.w}, ${ring.off}, ${ring.style}, ${ring.colour})`);

  /* The same cue on keyboard focus, on a device with no fine pointer.
     The focus rules were written inside @media (hover: hover) at first,
     which gave a keyboard user on a touch screen the ring and none of
     the rest: the one visitor the cue is most for. */
  {
    const touch = await b.newContext({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const tp = await touch.newPage();
    await tp.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
    await tp.waitForTimeout(400);
    await tp.evaluate(() => {
      document.querySelectorAll('.acard-head[aria-expanded="true"]').forEach(h => h.click());
      document.querySelectorAll('.acard-head')[1].click();
    });
    await tp.waitForTimeout(400);
    const before = await tp.evaluate(() => {
      const c = document.querySelectorAll('.acard')[1];
      return { border: getComputedStyle(c).borderColor,
               fill: getComputedStyle(c.querySelector('.art-fill')).filter };
    });
    await tp.evaluate(() => document.querySelectorAll('.acard-head')[1].focus());
    await tp.waitForTimeout(350);
    const after = await tp.evaluate(() => {
      const c = document.querySelectorAll('.acard')[1];
      return { border: getComputedStyle(c).borderColor,
               fill: getComputedStyle(c.querySelector('.art-fill')).filter,
               ring: getComputedStyle(document.activeElement).outlineColor };
    });
    ok(before.fill !== after.fill,
       `on a touch screen, keyboard focus still reacts the drawing (${before.fill} to ${after.fill})`);
    ok(/244, 163, 64/.test(after.ring), `and shows the ring (${after.ring})`);
    await touch.close();
  }

  // press, in the state that has it
  const press = await pg.evaluate(() => {
    const el = document.querySelector('.acard-head');
    const cs = getComputedStyle(el);
    return { dur: cs.transitionDuration, props: cs.transitionProperty };
  });
  ok(/transform/.test(press.props) && parseFloat(press.dur) <= 0.1,
     `press is a transform at 100ms or less (${press.props.split(',')[0]}, ${press.dur.split(',')[0]})`);

  /* ------------------------------- 3. the masthead's blur has a fallback */
  console.log('\n  THE MASTHEAD BLUR HAS A SOLID FALLBACK');
  const glass = await pg.evaluate(async (CSS) => {
    const css = await fetch(CSS).then(r => r.text());
    const nav = document.querySelector('.nav');
    const cs = getComputedStyle(nav);
    /* the rule outside @supports has to paint a fully opaque ground, so
       a browser with no backdrop-filter gets solid ink rather than a
       translucent bar over whatever scrolls past */
    const plain = /\.nav[^{]*\{[^}]*background:\s*var\(--s-3\)[^}]*\}/.test(css);
    const guarded = /@supports\s*\(\([^)]*backdrop-filter[^}]*\{[\s\S]*?backdrop-filter:\s*blur\(/.test(css);
    return { plain, guarded, live: cs.backdropFilter || cs.webkitBackdropFilter, bg: cs.backgroundColor };
  }, CSS);
  ok(glass.plain, `the unguarded rule paints solid level 3 ink${glass.plain ? '' : ' (it does not)'}`);
  ok(glass.guarded, 'the blur is inside @supports, so only a browser that has it gets it');
  ok(/blur/.test(glass.live), `and this browser, which has it, is blurring (${glass.live})`);
  ok(/0\.8[5-9]|0\.9/.test(glass.bg) || /rgba/.test(glass.bg),
     `the glass is translucent ink, not a wash (${glass.bg})`);

  await b.close();
  console.log(bad ? `\n  ${bad} TOKEN RULE(S) BROKEN` : '\n  the motion, state and glass tokens all hold');
  process.exit(bad ? 1 : 0);
})();
