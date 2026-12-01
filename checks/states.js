/* Contrast in the states a sweep of the page at rest never sees.

   The home page is the Action Center, and most of it is behind a tap:
   eight sections, five suggestions that open in place, and three steps
   inside an opened one. A sweep of the page as it loads measures the
   first of those and none of the rest, which is most of the product.

   So this drives the frame into every state it has and measures each
   one: every section's preview, every suggestion opened, and every
   opened suggestion at its date step and at its answer.

   The method is the page sweep's. Capture the frame as painted, capture
   it again with every glyph made transparent, and for each run of text
   read the colour that changed between the two as the ink and the
   lightest pixel of the second as the ground. A run whose two captures
   are identical was never painted and is skipped, which is how text
   hidden behind something else stops counting as readable.

   The probe also kills transitions and animations. Without that, a
   colour transition leaves the glyphs halfway to transparent when the
   second capture is taken, and the probe reads a half faded letter as
   the ground: a run at 11.3 was reported as 4.47.

   Both captures are decoded and compared inside the page. The earlier
   version of this check shipped five million pixel values across the
   bridge for each state and took twenty minutes to say nothing was
   wrong.

   Usage: node checks/states.js                                        */
const { chromium } = require('playwright');
const EXE = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/';

/* Everything below runs in the page: the two captures never leave it. */
const INPAGE = `async (shots) => {
  const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

  const read = async (b64) => {
    const im = new Image();
    await new Promise(r => { im.onload = r; im.src = 'data:image/png;base64,' + b64; });
    const c = document.createElement('canvas');
    c.width = im.width; c.height = im.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    return { w: im.width, h: im.height, px: g.getImageData(0, 0, im.width, im.height).data };
  };

  const lit = await read(shots.lit);
  const dark = await read(shots.dark);
  const out = [];

  const head = document.querySelector('.nav');
  const under = head ? head.getBoundingClientRect().bottom : 0;

  /* Everything that floats over the page: the masthead, and the card's
     own Try this footer on a phone. Text that has scrolled under one of
     these is not low contrast text, it is hidden text, and measuring it
     reads the overlay's own colour as the ground. The masthead was
     already handled by hand with its own guard; this is the same rule
     every overlay there is. */
  const overlays = [...document.querySelectorAll('body *')].filter(el => {
    const p = getComputedStyle(el).position;
    if (p !== 'sticky' && p !== 'fixed') return false;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }).map(el => ({ el, r: el.getBoundingClientRect() }));

  document.querySelectorAll('#actionCenter *').forEach(e => {
    if (e.closest('[hidden], .skip, .sr-only, script, style')) return;
    let o = 1, n = e;
    while (n && n.nodeType === 1) {
      const cs = getComputedStyle(n);
      if (cs.visibility === 'hidden' || cs.display === 'none') return;
      o *= parseFloat(cs.opacity); n = n.parentElement;
    }
    if (o < 0.9) return;
    const cs = getComputedStyle(e);
    [...e.childNodes].filter(t => t.nodeType === 3 && t.nodeValue.trim()).forEach(node => {
      const range = document.createRange(); range.selectNodeContents(node);
      [...range.getClientRects()].forEach(b => {
        if (b.width < 4 || b.height < 4) return;
        if (b.bottom < under || b.y > innerHeight) return;

        /* What the reader can actually see of this run.

           The section strip and the chapter rail scroll sideways, so a
           tab can sit outside its own scrollport, or off the viewport
           entirely, while still reporting a full sized rect: the Guests
           tab measures 47px wide at x -70. Clipping has to intersect the
           run with the viewport AND with every ancestor that clips, or
           the scan reads a band of unrelated page and calls it this
           text's ground. That is how a tab nobody could see was reported
           at 4.47 and 3.48 against a floor of 4.5.

           The masthead is glass over whatever is under it, so anything
           behind it is clipped away too. */
        let cl = b.x, ct = Math.max(b.y, under), crt = b.right, cb = b.bottom;
        for (let p = e.parentElement; p; p = p.parentElement) {
          const pc = getComputedStyle(p);
          if (!/auto|scroll|hidden|clip/.test(pc.overflowX + pc.overflowY)) continue;
          const pr = p.getBoundingClientRect();
          cl = Math.max(cl, pr.left); ct = Math.max(ct, pr.top);
          crt = Math.min(crt, pr.right); cb = Math.min(cb, pr.bottom);
        }
        cl = Math.max(cl, 0); ct = Math.max(ct, 0);
        crt = Math.min(crt, innerWidth); cb = Math.min(cb, innerHeight);

        /* Take away whatever floats on top. An overlay that contains
           this text is its own container, not something covering it,
           so those are left alone. */
        for (const o of overlays) {
          if (o.el.contains(e) || e.contains(o.el)) continue;
          if (o.r.right <= cl || o.r.left >= crt || o.r.bottom <= ct || o.r.top >= cb) continue;
          const coversWidth = o.r.left <= cl + 1 && o.r.right >= crt - 1;
          if (coversWidth) {
            if (o.r.top <= ct + 1) { ct = Math.max(ct, o.r.bottom); }     // covers from above
            else { cb = Math.min(cb, o.r.top); }                          // covers from below
          } else if (o.r.top <= ct + 1 && o.r.bottom >= cb - 1) {
            if (o.r.left <= cl + 1) { cl = Math.max(cl, o.r.right); }
            else { crt = Math.min(crt, o.r.left); }
          } else {
            return;                       // covered in a way this cannot clip around
          }
        }
        if (crt - cl < 4 || cb - ct < 4) return;     // not visible enough to read

        const x0 = Math.round(cl), y0 = Math.round(ct);
        const x1 = Math.min(lit.w, Math.round(crt));
        const y1 = Math.min(lit.h, Math.round(cb));
        if (x1 - x0 < 4 || y1 - y0 < 4) return;
        let best = 0, ink = null, ground = null, hi = -1;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const i = (lit.w * y + x) << 2;
            const d = Math.abs(lit.px[i] - dark.px[i])
                    + Math.abs(lit.px[i + 1] - dark.px[i + 1])
                    + Math.abs(lit.px[i + 2] - dark.px[i + 2]);
            if (d > best) { best = d; ink = [lit.px[i], lit.px[i + 1], lit.px[i + 2]]; }
            const l = L(dark.px[i], dark.px[i + 1], dark.px[i + 2]);
            if (l > hi) { hi = l; ground = [dark.px[i], dark.px[i + 1], dark.px[i + 2]]; }
          }
        }
        if (best <= 12 || !ground) return;          // nothing painted here
        let fg = (cs.color.match(/[\\d.]+/g) || []).map(Number);
        if ((fg.length > 3 && fg[3] === 0) || fg.length < 3) { fg = ink; }
        const px = parseFloat(cs.fontSize), weight = parseFloat(cs.fontWeight);
        const large = px >= 24 || (px >= 18.66 && weight >= 700);
        out.push({
          text: node.nodeValue.trim().slice(0, 30),
          cls: (e.className || '').toString().split(' ')[0] || e.tagName.toLowerCase(),
          px, floor: large ? 3 : 4.5,
          ratio: cr(L(fg[0], fg[1], fg[2]), L(ground[0], ground[1], ground[2])),
        });
      });
    });
  });
  return out;
}`;

(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });
  let measured = 0, failed = 0, worst = 99;
  const report = [];

  const look = async (pg, label) => {
    await pg.waitForTimeout(170);
    const litShot = (await pg.screenshot()).toString('base64');
    const tag = await pg.addStyleTag({ content:
      '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; transition: none !important; animation: none !important; }' });
    await pg.waitForTimeout(90);
    const darkShot = (await pg.screenshot()).toString('base64');
    await pg.evaluate(el => el.remove(), tag);
    const runs = await pg.evaluate(eval('(' + INPAGE + ')'), { lit: litShot, dark: darkShot });
    runs.forEach(r => {
      measured++;
      if (r.ratio < worst) worst = r.ratio;
      if (r.ratio < r.floor) {
        failed++;
        report.push(`    FAIL ${label}  .${r.cls} ${r.px}px "${r.text}"  ${r.ratio.toFixed(2)} against ${r.floor}`);
      }
    });
  };

  for (const [w, h, mob] of [[390, 700, true], [1440, 900, false]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, deviceScaleFactor: 1 });
    const pg = await ctx.newPage();
    const r = await pg.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
    if (!r || r.status() !== 200) {
      console.log(`\n  CANNOT READ ${BASE}index.html: HTTP ${r ? r.status() : 'no response'}`);
      process.exit(1);
    }
    await pg.locator('#actionCenter').scrollIntoViewIfNeeded();
    await pg.waitForTimeout(260);

    const cards = await pg.evaluate(() => document.querySelectorAll('.acard-head').length);
    if (!cards) { console.log('\n  MISSING: there are no suggestions in the Action Center'); process.exit(1); }
    for (let i = 0; i < cards; i++) {
      /* One card is open from the start, so a click is not the same as
         "open this one". Shut whatever is open, then open this one. */
      await pg.evaluate(n => {
        document.querySelectorAll('.acard-head[aria-expanded="true"]').forEach(function (h) { h.click(); });
        document.querySelectorAll('.acard-head')[n].click();
      }, i);
      await pg.locator('#actionCenter').scrollIntoViewIfNeeded();
      await look(pg, `${w}px card ${i + 1} open`);
      await pg.evaluate(() => document.querySelector('.acard-body:not([hidden]) [data-try]').click());
      await look(pg, `${w}px card ${i + 1} date`);
      await pg.evaluate(() => document.querySelector('.acard-body:not([hidden]) [data-skip]').click());
      await look(pg, `${w}px card ${i + 1} answer`);
      await pg.evaluate(n => {
        var h = document.querySelectorAll('.acard-head')[n];
        if (h.getAttribute('aria-expanded') === 'true') { h.click(); }
      }, i);
    }

    const tabs = await pg.evaluate(() => [...document.querySelectorAll('.appnav-btn')].map(t => t.textContent.trim()));
    for (let i = 0; i < tabs.length; i++) {
      await pg.evaluate(n => document.querySelectorAll('.appnav-btn')[n].click(), i);
      await pg.locator('#actionCenter').scrollIntoViewIfNeeded();
      await look(pg, `${w}px section ${tabs[i]}`);
    }
    await ctx.close();
  }
  await b.close();

  console.log(`\n  ${measured} runs measured in states the page sweep never reaches`);
  console.log(`  worst ratio ${worst === 99 ? 'none measured' : worst.toFixed(2)}`);
  if (!failed) { console.log('\n  every run in every state clears its floor'); }
  else { console.log(`\n  ${failed} RUN(S) BELOW THE FLOOR:`); report.forEach(l => console.log(l)); }
  process.exit(failed ? 1 : 0);
})();
