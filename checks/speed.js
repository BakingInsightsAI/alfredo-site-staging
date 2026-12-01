/* The speed gate.

   Home and What it does, on a phone over Slow 4G with a quarter speed
   processor, and again at laptop width. Three numbers, from the v13
   brief:

     LCP  2.5s or less
     INP  200ms or less, for opening a card and for switching a tab
     CLS  0

   It reads the production shaped copy on 8817, which is served over
   HTTP/1.1 with gzip, because that is the shape the real site has and
   an uncompressed directory listing on 8806 would flatter the numbers.

   Slow 4G is DevTools' own preset: 1.6 Mbit down, 750 Kbit up, 150ms of
   latency, with the processor at a quarter speed. The two emulations are
   set over CDP before the navigation starts, so the first byte is
   throttled like the rest.

   INP is read from the Event Timing API rather than timed from outside:
   an interaction's cost is the whole of it, from the input event to the
   frame that shows the result, and a stopwatch around a click() misses
   both ends of that.

   Usage: node checks/speed.js                                         */
const { chromium } = require('playwright');
const EXE = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const BASE = process.env.SPEED_BASE || 'http://127.0.0.1:8817/alfredo-site-staging/';

const LCP_MAX = 2500, INP_MAX = 200, CLS_MAX = 0;
const SLOW_4G = { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 };

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

/* Planted before anything else on the page, so no entry is missed. */
const WATCH = `
  window.__lcp = 0; window.__cls = 0; window.__inp = [];
  new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lcp = e.startTime; })
    .observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; })
    .observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.interactionId) window.__inp.push({ d: e.duration, n: e.name }); })
    .observe({ type: 'event', buffered: true, durationThreshold: 0 });
`;

(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });

  for (const [w, h, phone, label] of [[390, 700, true, 'phone, Slow 4G, quarter speed processor'],
                                      [1440, 900, false, 'laptop, Slow 4G, quarter speed processor']]) {
    console.log(`\n  ${label}  (${w} by ${h})`);
    for (const page of ['index.html', 'product.html']) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });
      const pg = await ctx.newPage();
      await pg.addInitScript(WATCH);
      const cdp = await ctx.newCDPSession(pg);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', SLOW_4G);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

      const r = await pg.goto(BASE + page, { waitUntil: 'load', timeout: 60000 });
      if (!r || r.status() !== 200) {
        console.log(`    CANNOT READ ${BASE + page}: HTTP ${r ? r.status() : 'no response'}`);
        process.exit(1);
      }
      await pg.waitForTimeout(2500);

      /* the two interactions the brief names, driven as a person would:
         a real pointer press, not a dispatched event */
      if (page === 'index.html') {
        await pg.locator('.acard-head').nth(2).click();
        await pg.waitForTimeout(700);
        await pg.locator('.appnav-btn').nth(3).click();
      } else {
        await pg.locator('.chapter-tab').nth(2).click();
        await pg.waitForTimeout(700);
        await pg.locator('.chapter-tab').nth(4).click();
      }
      await pg.waitForTimeout(1200);

      const m = await pg.evaluate(() => ({
        lcp: Math.round(window.__lcp),
        cls: Math.round(window.__cls * 10000) / 10000,
        inp: window.__inp.length ? Math.round(Math.max(...window.__inp.map(e => e.d))) : 0,
        n: window.__inp.length,
      }));

      console.log(`    ${page}`);
      ok(m.lcp <= LCP_MAX, `      LCP ${(m.lcp / 1000).toFixed(2)}s against 2.50s`);
      ok(m.inp <= INP_MAX, `      INP ${m.inp}ms against 200ms, worst of ${m.n} interactions`);
      ok(m.cls <= CLS_MAX, `      CLS ${m.cls} against 0`);
      await ctx.close();
    }
  }

  await b.close();
  console.log(bad ? `\n  ${bad} SPEED NUMBER(S) OVER WHAT IS ALLOWED` : '\n  every speed number is inside the gate');
  process.exit(bad ? 1 : 0);
})();
