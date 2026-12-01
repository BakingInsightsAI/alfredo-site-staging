/* The rules that cut across pages, checked on the built site.

   Five of them, each here because the site broke it at least once:

   1. No visible text below 12px. Labels crept to 10 and 11px as they
      were squeezed into tighter frames.
   2. One track record. Three pages used to carry three different sets
      of rows, so a reader who visited two of them met two histories of
      the same business.
   3. The 57 ingredient cost errors is a real figure from a real client.
      It must never sit inside anything labelled illustrative.
   4. The trial loop on the home page must actually reach the track
      record: try a suggestion, set a date, see the answer, and the
      finished trial lands as a row.
   5. Every anchor into What it does must open its chapter, not just
      exist. An anchor that lands on a hidden panel is a dead link that
      looks alive.

   Usage: node checks/rules.js                                          */
const { chromium } = require('playwright');
const EXE = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/';
const PAGES = (process.env.PAGES || 'index.html,product.html,honesty.html,pilot.html,pricing.html,faq.html').split(',');

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

(async () => {
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  const go = async (p) => {
    const r = await pg.goto(BASE + p, { waitUntil: 'networkidle' });
    if (!r || r.status() !== 200) {
      console.log(`\n  CANNOT READ ${BASE + p}: HTTP ${r ? r.status() : 'no response'}`);
      process.exit(1);
    }
    await pg.waitForTimeout(400);
  };

  /* ------------------------------------------ 1. nothing below 12px */
  console.log('\n  NO VISIBLE TEXT BELOW 12px');
  for (const p of PAGES) {
    await go(p);
    const small = await pg.evaluate(() => {
      const out = [];
      document.querySelectorAll('body *').forEach(e => {
        const own = [...e.childNodes].filter(n => n.nodeType === 3 && n.nodeValue.trim())
          .map(n => n.nodeValue.trim()).join(' ');
        if (!own) return;
        if (e.closest('[hidden], .sr-only, .skip, script, style, noscript')) return;
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        const box = e.getBoundingClientRect();
        if (box.width < 2 || box.height < 2) return;
        const px = parseFloat(cs.fontSize);
        if (px < 12) out.push(`${px}px ${e.tagName.toLowerCase()}.${(e.className || '').toString().split(' ')[0]} "${own.slice(0, 30)}"`);
      });
      return [...new Set(out)];
    });
    ok(small.length === 0, `${p.padEnd(13)} ${small.length ? small.join(' | ') : 'nothing under 12px'}`);
  }

  /* ----------------------------------------- 2. one track record */
  console.log('\n  ONE TRACK RECORD, SHARED');
  const seen = {};
  for (const p of ['index.html', 'product.html', 'honesty.html']) {
    await go(p);
    // the record is behind a tab on two of the three pages
    await pg.evaluate(() => {
      const t = [...document.querySelectorAll('.appnav-btn, .chapter-tab')]
        .find(x => x.textContent.trim() === 'Track record');
      if (t) t.click();
    });
    await pg.waitForTimeout(350);
    seen[p] = await pg.evaluate(() => [...document.querySelectorAll('.ledger-row-v9')]
      .filter(r => !r.closest('[hidden]'))
      .map(r => r.querySelector('.ledger-action').textContent.trim() + ' = '
              + r.querySelector('.ledger-verdict').textContent.trim()));
  }
  const home = new Set(seen['index.html']);
  const prod = new Set(seen['product.html']);
  const hon  = new Set(seen['honesty.html']);
  ok(home.size >= 4, `the home page shows ${home.size} rows`);
  ok([...prod].every(r => home.has(r)) && prod.size === home.size,
     `What it does shows the same ${prod.size} rows`);
  const extra = [...hon].filter(r => !home.has(r));
  ok([...home].every(r => hon.has(r)) && extra.length <= 1,
     `Why trust it shows the same rows${extra.length ? ' plus one of its own: ' + extra.join(', ') : ''}`);
  // the same action never carries two different answers
  const byAction = {};
  [].concat(seen['index.html'], seen['product.html'], seen['honesty.html']).forEach(r => {
    const [action, answer] = r.split(' = ');
    (byAction[action] = byAction[action] || new Set()).add(answer);
  });
  const clash = Object.keys(byAction).filter(a => byAction[a].size > 1);
  ok(clash.length === 0, `no row carries two answers${clash.length ? ': ' + clash.join(', ') : ''}`);

  /* ---------------------------- 3. the 57 is never illustrative */
  console.log('\n  THE REAL FIGURE IS NEVER LABELLED ILLUSTRATIVE');
  for (const p of PAGES) {
    await go(p);
    const where = await pg.evaluate(() => {
      const out = [];
      document.querySelectorAll('body *').forEach(e => {
        const own = [...e.childNodes].filter(n => n.nodeType === 3 && n.nodeValue.trim())
          .map(n => n.nodeValue.trim()).join(' ');
        if (!/\b57\b/.test(own)) return;
        /* The nearest frame it sits in, and whether that frame calls
           itself illustrative. A page-wide ancestor is not a label: the
           question is whether the panel around the figure carries one. */
        const frame = e.closest('.panel, .appwin, .acard, .ledger, .ledger-v9, figure');
        const inside = frame && frame.querySelector('.tag-sample, .illustrative, .example-tag')
          ? ((frame.className || '').toString().split(' ')[0] || frame.tagName)
          : null;
        out.push({ text: own.slice(0, 60), inside });
      });
      return out;
    });
    where.forEach(w => ok(!w.inside,
      `${p.padEnd(13)} "${w.text}"${w.inside ? ' sits inside .' + w.inside + ', which is labelled illustrative' : ' carries no illustrative label'}`));
  }

  /* --------------------------- 4. the trial loop reaches the record */
  console.log('\n  THE TRIAL LOOP REACHES THE TRACK RECORD');
  await go('index.html');
  const before = await pg.evaluate(() => document.querySelectorAll('#homeRecord .ledger-row-v9').length);
  await pg.locator('.acard.is-first [data-try]').click();
  await pg.waitForTimeout(250);
  await pg.locator('.acard.is-first [data-skip]').click();
  await pg.waitForTimeout(350);
  const answered = await pg.evaluate(() => {
    const s = document.querySelector('.acard.is-first .acard-step:not([hidden])');
    return { step: s.getAttribute('data-step'), answer: (s.querySelector('.acard-answer') || {}).textContent };
  });
  ok(answered.step === 'answer', `setting a date gives the answer step ("${answered.answer}")`);
  await pg.locator('.acard.is-first [data-torecord]').click();
  await pg.waitForTimeout(450);
  const after = await pg.evaluate(() => {
    const rows = [...document.querySelectorAll('#homeRecord .ledger-row-v9')];
    const pane = document.querySelector('.apppanel:not([hidden])');
    return { count: rows.length, pane: pane.id,
             top: rows[0] ? rows[0].querySelector('.ledger-action').textContent.trim() : null };
  });
  ok(after.count === before + 1, `the finished trial is added as a row (${before} then ${after.count})`);
  ok(after.pane === 'panel-record', `and the track record is what is showing (${after.pane})`);
  ok(/Stop prices/.test(after.top || ''), `at the top of the list: "${after.top}"`);

  /* ------------------------ 5. every anchor opens its chapter */
  console.log('\n  EVERY ANCHOR INTO WHAT IT DOES OPENS ITS CHAPTER');
  await go('index.html');
  const links = await pg.evaluate(() => [...new Set([...document.querySelectorAll('a[href*="product.html#"]')]
    .map(a => a.getAttribute('href')))]);
  const ALSO = ['product.html#board', 'product.html#demo', 'product.html#intel', 'product.html#chat'];
  for (const href of [...new Set(links.concat(ALSO))]) {
    await pg.goto(BASE + href, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(600);
    const open = await pg.evaluate(hash => {
      const id = hash.split('#')[1];
      const target = document.getElementById(id);
      const chapter = target && target.closest ? target.closest('.chapter') : null;
      const showing = [...document.querySelectorAll('.chapter')].filter(c => !c.hidden);
      const tab = document.querySelector('.chapter-tab[aria-selected="true"]');
      // an anchor may point at the viewer, or at something outside it
      const outside = !!target && !chapter;
      const seen = !!target && target.getBoundingClientRect
        && !!(target.offsetWidth || target.offsetHeight || target.getClientRects().length
              || (target.parentElement && target.parentElement.offsetHeight));
      return { found: !!target, outside, seen, chapter: chapter ? chapter.id : null,
               showing: showing.length, showingId: showing[0] ? showing[0].id : null,
               tab: tab ? tab.textContent.trim() : null };
    }, href);
    if (open.outside) {
      ok(open.found && open.seen, `${href.padEnd(26)} lands outside the viewer, on something visible`);
    } else {
      ok(open.found && open.showing === 1 && open.showingId === open.chapter,
         `${href.padEnd(26)} opens "${open.tab}" (${open.showingId})`);
    }
  }

  /* ---------------- 6. the overview tiles open the chapters they name */
  console.log('\n  EVERY OVERVIEW TILE OPENS ITS CHAPTER');
  await go('product.html');
  const tiles = await pg.evaluate(() => [...document.querySelectorAll('[data-bento]')]
    .map(t => ({ key: t.getAttribute('data-bento'), href: t.getAttribute('href'),
                 name: t.querySelector('.bento-name').textContent.trim() })));
  ok(tiles.length === 7, `the overview has ${tiles.length} tiles`);
  for (const t of tiles) {
    // leave the chapter it names, so the click has to do the work
    await pg.evaluate(() => { const o = document.querySelectorAll('.chapter-tab'); o[o.length - 1].click(); });
    await pg.waitForTimeout(220);
    await pg.locator(`[data-bento="${t.key}"]`).click();
    await pg.waitForTimeout(320);
    const open = await pg.evaluate(() => {
      const showing = [...document.querySelectorAll('.chapter')].filter(c => !c.hidden);
      const tab = document.querySelector('.chapter-tab[aria-selected="true"]');
      return { n: showing.length, id: showing[0] ? showing[0].id : null, tab: tab ? tab.textContent.trim() : null };
    });
    ok(open.n === 1 && '#' + open.id === t.href,
       `${t.name.padEnd(11)} opens "${open.tab}" (${open.id})`);
  }

  /* ------------------------- 7. the new suggestion arrives, once, late */
  console.log('\n  THE NEWEST SUGGESTION ARRIVES AFTER THE FRAME');
  await go('index.html');
  await pg.locator('#actionCenter').scrollIntoViewIfNeeded();
  await pg.waitForTimeout(150);
  const held = await pg.evaluate(() => {
    const li = document.querySelector('.acards > li.is-newest');
    return { there: !!li, opacity: li ? getComputedStyle(li).opacity : null,
             tag: li ? (li.querySelector('.tag-new') || {}).textContent : null,
             inMarkup: !!li && li.getBoundingClientRect().height > 20 };
  });
  ok(held.there && held.inMarkup,
     `the newest card holds its space from the start, so nothing moves when it arrives (${Math.round(held.inMarkup)})`);
  ok(!!held.tag, `and says why it is new: "${(held.tag || '').trim()}"`);
  await pg.waitForTimeout(2200);
  const arrived = await pg.evaluate(() => {
    const li = document.querySelector('.acards > li.is-newest');
    return { opacity: getComputedStyle(li).opacity,
             flagged: document.getElementById('actionCenter').classList.contains('is-newest-in') };
  });
  ok(arrived.flagged && parseFloat(arrived.opacity) > 0.95,
     `and it is there a second and a half later (opacity ${arrived.opacity})`);

  /* -------------------------- 8. the drawing draws once, and stays drawn */
  console.log('\n  THE EVIDENCE PEEK DRAWS ONCE');
  const peek = await pg.evaluate(() => {
    const art = document.querySelector('.acard.is-first .art[data-art]');
    return { drawn: art.classList.contains('is-drawn') };
  });
  ok(peek.drawn, 'the card that is open at first paint has its drawing drawn');
  await pg.locator('.acard-head').nth(1).click();
  await pg.waitForTimeout(500);
  const second = await pg.evaluate(() => {
    const art = document.querySelector('.acard-body:not([hidden]) .art[data-art]');
    const fill = art.querySelector('.art-fill, .art-ratio-figure');
    return { drawn: art.classList.contains('is-drawn'),
             shown: fill ? getComputedStyle(fill).transform : null };
  });
  ok(second.drawn, 'opening another card draws its drawing too');

  /* ------------- 9. Try this stays on screen while its card is open */
  console.log('\n  TRY THIS STAYS ON SCREEN ON A PHONE');
  {
    const ph = await b.newContext({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const pp = await ph.newPage();
    await pp.goto(BASE + 'index.html', { waitUntil: 'networkidle' });
    await pp.waitForTimeout(400);
    let pinned = 0, tried = 0;
    for (const i of [1, 2, 3, 4]) {
      await pp.locator('.acard-head').nth(i).click();
      await pp.waitForTimeout(260);
      // scroll until the card's bottom is below the fold, which is when
      // the button would otherwise go with it
      await pp.evaluate(n => {
        const c = document.querySelectorAll('.acard')[n];
        window.scrollBy(0, c.getBoundingClientRect().top - 220);
      }, i);
      await pp.waitForTimeout(260);
      const r = await pp.evaluate(n => {
        const c = document.querySelectorAll('.acard')[n];
        const a = c.querySelector('.acard-step[data-step="detail"] .acard-actions');
        const cb = c.getBoundingClientRect(), ab = a.getBoundingClientRect();
        return { below: cb.bottom > innerHeight, top: ab.top, bottom: ab.bottom, vh: innerHeight,
                 title: c.querySelector('.acard-title').textContent.trim().slice(0, 26) };
      }, i);
      if (!r.below) continue;          // the card fits; there is nothing to pin
      tried++;
      const seen = r.bottom <= r.vh + 1 && r.top >= 0;
      if (seen) pinned++;
      ok(seen, `"${r.title}" keeps Try this on screen (${Math.round(r.top)}..${Math.round(r.bottom)} of ${r.vh})`);
    }
    ok(tried > 0, `${tried} card(s) ran past the fold, so the rule was actually exercised`);
    await ph.close();
  }

  await b.close();
  console.log(bad ? `\n  ${bad} RULE(S) BROKEN` : '\n  every cross page rule holds');
  process.exit(bad ? 1 : 0);
})();
