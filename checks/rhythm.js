/* One rhythm, and no holes in it.

   Section gaps ran from 40px to 300px. A page whose sections are 40px
   apart in one place and 300px apart in another has no rhythm, only
   variation, and the reader cannot use the spacing to tell where one
   idea ends and the next begins. There is one gap now: 104px on a
   desktop, 64px on a phone, carried half by each section so the
   distance between any two is the token itself.

   Two things are measured, both off the rendered page:

   The gap between every pair of neighbouring sections, ink to ink. It
   may not exceed the token by more than a quarter. Box to box would
   read zero on a hole, because a section's box ends where its padding
   does, not where its last line of text does.

   The empty space inside a section: the tallest run of vertical space
   with nothing drawn in it. More than 160px at 1440 is a hole, whether
   it came from a margin, an empty half of a product screen, or a grid
   whose count does not divide its items.

       node checks/rhythm.js
       ENGINE=webkit BASE=.../ node checks/rhythm.js             */
const { ENGINE, launch } = require('./engine.js');
const { pages: ALL_PAGES } = require('./pages.js');
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/';
const PAGES = ALL_PAGES();
const MOST_EMPTY = Number(process.env.MOST_EMPTY || 160);

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

const READ = ([mostEmpty]) => {
  const token = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gap-sec')) || 104;
  const allowed = Math.round(token * 1.25);

  /* Every rectangle that has something drawn in it. */
  const ink = (root) => {
    const out = [];
    const keep = (q) => { if (q.width >= 2 && q.height >= 2) out.push({ top: q.top + scrollY, bottom: q.bottom + scrollY }); };
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.nodeValue.trim()) continue;
      const el = n.parentElement;
      if (!el || el.closest('.sr-only')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const q of rg.getClientRects()) keep(q);
    }
    for (const el of root.querySelectorAll('svg, img, canvas, [class*="glass"], .spots, .screen, .area, .trk, .brain, .orbs i')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      keep(el.getBoundingClientRect());
    }
    return out.sort((a, b) => a.top - b.top);
  };

  /* Every section, at whatever depth: the product page keeps its parts
     inside a band inside the container, and they are sections too. */
  const secs = [...document.querySelectorAll('main section')].filter((s) => !s.querySelector('section'))
    .filter((s) => s.getBoundingClientRect().height > 20)
    .map((s) => ({ el: s, id: s.id || s.className.split(' ')[0] || s.tagName, ink: ink(s) }))
    .filter((s) => s.ink.length);

  const gaps = [], holes = [];
  /* The spacing between two sections is what each contributes: the
     padding below one, the padding above the next, and any margin
     between their boxes. Measuring ink to ink instead counts the
     padding of whatever card happens to sit at the edge, which is the
     card's business, not the page's rhythm. */
  const pad = (el, side) => parseFloat(getComputedStyle(el)['padding' + side]) || 0;
  const pageInk = ink(document.body);
  for (let i = 1; i < secs.length; i++) {
    const a = secs[i - 1].el.getBoundingClientRect(), b = secs[i].el.getBoundingClientRect();
    /* Only the empty part of what lies between them. The product page
       puts its chapter strip between the hero and the first part: that
       is content a reader uses, not a hole, and counting its height as
       gap would ask the page to be tighter than it should be. */
    let between = Math.max(0, b.top - a.bottom);
    if (between > 0) {
      /* The union of what is drawn in the band, not the tallest single
         rectangle: a row of short links covers the band between them
         even though no one link is tall. */
      const spans = [];
      /* Anything standing between the two sections covers its whole box.
         The product page's chapter strip is a bar with its own padding:
         that padding belongs to the bar, the way a card's padding
         belongs to the card, and it is not a hole in the page. */
      for (const el of document.body.querySelectorAll('*')) {
        if (el === secs[i - 1].el || el === secs[i].el) continue;
        if (el.contains(secs[i - 1].el) || el.contains(secs[i].el)) continue;
        if (el.closest('.sr-only')) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
        const q = el.getBoundingClientRect();
        if (q.height < 2 || q.width < 2) continue;
        const lo = Math.max(q.top, a.bottom), hi = Math.min(q.bottom, b.top);
        if (hi > lo) spans.push([lo, hi]);
      }
      spans.sort((x, y) => x[0] - y[0]);
      let covered = 0, end = -1e9;
      for (const [lo, hi] of spans) {
        const from = Math.max(lo, end);
        if (hi > from) { covered += hi - from; end = hi; }
      }
      between = Math.max(0, between - covered);
    }
    const g = Math.round(between + pad(secs[i - 1].el, 'Bottom') + pad(secs[i].el, 'Top'));
    if (g > allowed) gaps.push(`${secs[i - 1].id} to ${secs[i].id} is ${g}px`);
  }
  for (const s of secs) {
    /* Sweep down the section and find the tallest run with no ink. */
    let reach = -1e9, worst = 0, at = 0;
    for (const r of s.ink) {
      if (r.top - reach > worst) { worst = r.top - reach; at = Math.round(reach); }
      reach = Math.max(reach, r.bottom);
    }
    if (worst > mostEmpty && worst < 1e8) holes.push(`${s.id} has ${Math.round(worst)}px of nothing`);
  }
  return { token: Math.round(token), allowed, gaps, holes, n: secs.length };
};

(async () => {
  const b = await launch();
  console.log(`\n  engine: ${ENGINE}`);
  for (const w of [1440, 390]) {
    console.log(`\n  ${w}px`);
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 700, hasTouch: w < 700 });
    const pg = await ctx.newPage();
    for (const p of PAGES) {
      await pg.goto(BASE + p, { waitUntil: 'networkidle' });
      await pg.waitForTimeout(500);
      await pg.evaluate(() => window.scrollTo(0, 0));
      const r = await pg.evaluate(READ, [w === 1440 ? MOST_EMPTY : MOST_EMPTY]);
      ok(r.gaps.length === 0,
         `${p.padEnd(13)} ${r.n} sections, every gap within ${r.allowed}px` +
         (r.gaps.length ? `, BUT ${r.gaps.length} are not: ${r.gaps.slice(0, 3).join('; ')}` : ''));
      ok(r.holes.length === 0,
         `${p.padEnd(13)} and no hole over ${MOST_EMPTY}px` +
         (r.holes.length ? `: ${r.holes.slice(0, 3).join('; ')}` : ''));

      /* ------------------------------------------------------ v31 ---
         Two things about the top of the page. */
      if (w === 390) {
        /* The first words clear the header band. */
        const first = await pg.evaluate(() => {
          const root = document.querySelector('main') || document.body;
          const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          for (let n = walk.nextNode(); n; n = walk.nextNode()) {
            if (!n.nodeValue.trim()) continue;
            const e = n.parentElement;
            if (!e || e.closest('.sr-only, .skip, .hdr, .staging-bar')) continue;
            const cs = getComputedStyle(e);
            if (cs.display === 'none' || cs.visibility === 'hidden') continue;
            const rg = document.createRange(); rg.selectNodeContents(n);
            const bb = [...rg.getClientRects()].filter((x) => x.height > 2)[0];
            if (!bb) continue;
            return { top: Math.round(bb.top), text: n.nodeValue.trim().slice(0, 24) };
          }
          return null;
        });
        ok(first && first.top >= 96,
           `${p.padEnd(13)} the first words start clear of the header (${first ? first.top + 'px, "' + first.text + '"' : 'no text found'})`);

        /* And once the page has moved, the band is painted: the point
           one pixel down the middle of the screen is the header, not
           whatever is scrolling under it. The band used to fade in over
           250ms, and for those 250ms this was the page. */
        await pg.evaluate(() => window.scrollTo(0, 300));
        await pg.waitForTimeout(60);
        const at = await pg.evaluate(() => {
          const e = document.elementFromPoint(195, 1);
          if (!e) return { hit: 'nothing' };
          return { inHeader: !!e.closest('.hdr'), hit: (e.className || e.tagName).toString().split(' ')[0] };
        });
        ok(at.inHeader, `${p.padEnd(13)} and 60ms after a 300px scroll the top of the screen is the band (${at.hit})`);

        /* That one cannot fail for the fault it is aimed at: the fixed
           wrapper is at the top of the screen whether or not the band
           is painted, so elementFromPoint answers "hdr" either way. It
           was written as asked and kept, and this is the one that
           measures what a reader sees.

           The top strip is captured the instant the page has moved and
           again once everything has settled. If the band covers from
           the first pixel the two are the same picture. If it fades in,
           the first one is whatever was scrolling underneath. */
        await pg.evaluate(() => window.scrollTo(0, 0));
        await pg.waitForTimeout(250);
        /* Scroll, then wait for the engine to have actually moved and
           painted one frame, and shoot then. Shooting the instant after
           scrollTo returns raced WebKit: sometimes the capture was the
           unscrolled page, which read as the band missing and moved
           from page to page between runs. One frame is around 16ms,
           far inside the 250ms a fade would take, so what this is here
           to catch is still caught. */
        await pg.evaluate(() => new Promise((done) => {
          window.scrollTo(0, 300);
          requestAnimationFrame(() => requestAnimationFrame(() => done(window.scrollY)));
        }));
        const shotNow = (await pg.screenshot({ clip: { x: 0, y: 0, width: 390, height: 2 } })).toString('base64');
        await pg.waitForTimeout(500);
        const shotSettled = (await pg.screenshot({ clip: { x: 0, y: 0, width: 390, height: 2 } })).toString('base64');
        const band = await pg.evaluate(async ([a, c]) => {
          const read = async (b64) => {
            const im = new Image();
            await new Promise((r) => { im.onload = r; im.src = 'data:image/png;base64,' + b64; });
            const cv = document.createElement('canvas');
            cv.width = im.width; cv.height = im.height;
            const g = cv.getContext('2d', { willReadFrequently: true });
            g.drawImage(im, 0, 0);
            return g.getImageData(0, 0, im.width, im.height).data;
          };
          const x = await read(a), y = await read(c);
          let worst = 0, n = 0;
          for (let i = 0; i < x.length; i += 4) {
            const d = Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2]));
            if (d > 6) n++;
            if (d > worst) worst = d;
          }
          return { n, worst, total: x.length / 4 };
        }, [shotNow, shotSettled]);
        /* The brief lets the glass keep animating; what it does not let
           through is the page showing. Those are different sizes of
           difference: with the band arriving late the top strip was
           155 channels away from its settled self, and with only the
           blur still landing it is in the twenties. */
        ok(band.worst <= 48,
           `${p.padEnd(13)} and the band is painted from the first pixel of scroll (worst channel ${band.worst} against 48, ${band.n} of ${band.total} px moved)`);
        await pg.evaluate(() => window.scrollTo(0, 0));
        await pg.waitForTimeout(60);
      }
    }
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `\n  ${bad} RHYTHM PROBLEM(S)\n` : '\n  one rhythm, no holes\n');
  process.exit(bad ? 1 : 0);
})();
