/* Inventory and purchase receipts, on the site.

   v37 put two features on the site that are not live for every
   customer. CLAUDE.md section 3 says what that costs: a visible "New"
   label wherever either one appears as a feature, and one sentence,
   word for word, on every page that shows them. A caveat that is on
   three pages out of four is not a caveat, it is a thing somebody
   forgot, so this counts it on each page rather than trusting that the
   template was written once.

   Four rules, all of them read off the rendered page:

   1. The sentence. Once on What it does, once on home, once on
      pricing, twice on the questions page, which is where it ends each
      of the two answers rather than standing on its own. Counted in
      what a reader can see, so the copy inside a JSON-LD block is not
      counted twice over.

   2. The label. Every tile, plan line, source and finding that v37
      named carries it, found by its own words and not by its position,
      so this still means something when the order moves.

   3. The two anchors. #inventory and #receipts live inside a tab pane
      that is hidden until its tab is pressed, so a plain link to either
      one would land nowhere and say nothing. Both are followed the two
      ways a reader arrives: typed into the address bar, which is a
      load, and pressed on the page, which is a hash change.

   4. One sources list. Home and What it does draw the same six, in the
      same order, because they read the same key: two lists that agree
      today and drift in a month are the reason that key exists.

       node checks/newfeat.js
       ENGINE=webkit BASE=.../ node checks/newfeat.js              */
const { ENGINE, launch } = require('./engine.js');
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/';

/* The sentence, and the words every label has to sit beside. Written
   out from the v37 prompt rather than read from the YAML: a check that
   reads its expectations from the thing it is checking agrees with it
   by construction and can never fail. */
const NOTE = 'Inventory and purchase receipts are new. We are setting them up with our first partners.';
const SAYS = { 'product.html': 1, 'index.html': 1, 'pricing.html': 1, 'faq.html': 2 };
const LABEL = 'New';
/* What has to carry the label, by the words it sits beside. */
const LABELLED = {
  'product.html': [
    'Inventory that follows your orders.',      // the section heading
    'Purchase receipts, checked line by line.', // the section heading
    'Inventory',                                // the full list tile
    'Purchase receipts',                        // the full list tile
    'Your week in one line',                    // the full list tile
    'Stock',                                    // the sixth source, in the hero
  ],
  'index.html': [
    'Stock',                                    // the sixth source, in the diagram
    'Keep more of what you make',               // the salmon finding's own row
  ],
  'pricing.html': [
    'Know what is on the shelf and how long it will last',
    'Check every purchase receipt against the last price paid',
  ],
};
/* The salmon finding is the one that needs Stock to exist. Its label
   sits in the row with the growth label, which two other cards also
   carry, so it is found by the finding's own words. */
const FINDING = 'Five portions of salmon';
const SOURCES = ['Sales', 'Costs', 'Stock', 'Guests', 'Reviews', 'Around you'];
const ANCHORS = ['inventory', 'receipts'];

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

(async () => {
  const b = await launch();
  console.log(`\n  engine: ${ENGINE}`);
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const pg = await ctx.newPage();

  /* ------------------------------------------- 1. the sentence, counted */
  console.log('\n  THE SENTENCE CLAUDE.MD NAMES, ON EVERY PAGE THAT SHOWS THEM');
  for (const [page, want] of Object.entries(SAYS)) {
    const r = await pg.goto(BASE + page, { waitUntil: 'networkidle' });
    if (!r || r.status() >= 400) { ok(false, `${page} could not be read`); continue; }
    await pg.waitForTimeout(250);
    /* Every pane and every answer, open or not. A tab nobody has
       pressed is still on the page and the sentence under the two new
       sections is in one; a folded answer is still an answer, and
       innerText does not read a closed details. Opening both is what
       makes this count what a reader can reach rather than what happens
       to be unfolded when the page lands. */
    const n = await pg.evaluate((note) => {
      for (const el of document.querySelectorAll('[hidden]')) el.removeAttribute('hidden');
      for (const el of document.querySelectorAll('details')) el.open = true;
      const seen = document.body.innerText.replace(/\s+/g, ' ');
      return seen.split(note).length - 1;
    }, NOTE);
    ok(n === want, `${page.padEnd(13)} says it ${n} time(s), wanted ${want}`);
  }

  /* --------------------------------------------- 2. the label, per thing */
  console.log('\n  THE LABEL, ON EVERY FEATURE THAT IS NEW');
  for (const [page, names] of Object.entries(LABELLED)) {
    await pg.goto(BASE + page, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(250);
    const r = await pg.evaluate(([names, label, finding]) => {
      for (const el of document.querySelectorAll('[hidden]')) el.removeAttribute('hidden');
      for (const el of document.querySelectorAll('details')) el.open = true;
      const tags = [...document.querySelectorAll('.new-tag')];
      const out = { total: tags.length, missing: [], wrong: [] };
      for (const t of tags) if (t.textContent.trim() !== label) out.wrong.push(t.textContent.trim());
      for (const want of names) {
        /* The label's nearest block that carries the words: a heading,
           a list item, a card. Walking up from the tag is what ties the
           two together, rather than hoping they are siblings. */
        const near = tags.some((t) => {
          for (let e = t.parentElement, up = 0; e && up < 5; e = e.parentElement, up++) {
            const txt = (e.textContent || '').replace(/\s+/g, ' ');
            if (txt.includes(want)) return true;
          }
          return false;
        });
        if (!near) out.missing.push(want);
      }
      /* The finding card, by its own words. */
      const card = [...document.querySelectorAll('.out')].find((o) => (o.textContent || '').includes(finding));
      out.findingHasTag = card ? !!card.querySelector('.new-tag') : null;
      return out;
    }, [names, LABEL, FINDING]);
    ok(r.missing.length === 0,
       `${page.padEnd(13)} ${r.total} label(s), each beside what it names` +
       (r.missing.length ? `, BUT nothing labelled: ${r.missing.join('; ')}` : ''));
    ok(r.wrong.length === 0, `${page.padEnd(13)} and every one reads "${LABEL}"` + (r.wrong.length ? `, BUT: ${r.wrong.join(', ')}` : ''));
    if (page === 'index.html') {
      ok(r.findingHasTag === true, `${page.padEnd(13)} and the "${FINDING}" finding carries one (${r.findingHasTag})`);
    }
  }

  /* ---------------------------------- 3. the two anchors, both arrivals */
  console.log('\n  A LINK TO A SECTION INSIDE A HIDDEN PANE');
  for (const id of ANCHORS) {
    /* Typed in, or followed from another page: a load with the hash. */
    await pg.goto(BASE + 'product.html#' + id, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(900);
    const onLoad = await pg.evaluate((id) => {
      const el = document.getElementById(id);
      if (!el) return { there: false };
      const pane = el.closest('[role="tabpanel"]');
      const tab = pane ? document.getElementById(pane.getAttribute('aria-labelledby')) : null;
      const q = el.getBoundingClientRect();
      return {
        there: true,
        paneOpen: pane ? !pane.hasAttribute('hidden') : null,
        tabOn: tab ? tab.getAttribute('aria-selected') === 'true' : null,
        tabName: tab ? tab.textContent.trim() : null,
        /* In view: the section's top edge is on the screen and clear of
           the header, which is fixed and about 72px tall. */
        top: Math.round(q.top), inView: q.top > 60 && q.top < innerHeight && q.height > 0,
      };
    }, id);
    ok(onLoad.there && onLoad.paneOpen && onLoad.tabOn && onLoad.inView,
       `#${id.padEnd(10)} on load: the ${JSON.stringify(onLoad.tabName)} tab is open and the section is in view (top ${onLoad.top})`);

    /* Pressed on the page: a hash change, with another tab showing. */
    await pg.goto(BASE + 'product.html', { waitUntil: 'networkidle' });
    await pg.waitForTimeout(400);
    await pg.evaluate(() => { const t = document.querySelectorAll('.otab')[0]; if (t) t.click(); });
    await pg.waitForTimeout(300);
    await pg.evaluate((id) => { location.hash = '#' + id; }, id);
    await pg.waitForTimeout(900);
    const onHash = await pg.evaluate((id) => {
      const el = document.getElementById(id);
      const pane = el && el.closest('[role="tabpanel"]');
      const q = el && el.getBoundingClientRect();
      return { paneOpen: pane ? !pane.hasAttribute('hidden') : null,
               inView: q ? (q.top > 60 && q.top < innerHeight && q.height > 0) : false,
               top: q ? Math.round(q.top) : null };
    }, id);
    ok(onHash.paneOpen && onHash.inView,
       `#${id.padEnd(10)} on hash change, from another tab: the pane opens and it is in view (top ${onHash.top})`);
  }

  /* ------------------------------------------- 4. one list of sources */
  console.log('\n  ONE LIST OF SOURCES, READ BY BOTH PAGES');
  const read = async (page, sel) => {
    await pg.goto(BASE + page, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(250);
    return pg.evaluate((sel) => [...document.querySelectorAll(sel)]
      .map((e) => (e.textContent || '').replace(/\s+/g, ' ').replace(/ New$/, '').trim()), sel);
  };
  const onHome = await read('index.html', '.srcs .node b');
  const onProduct = await read('product.html', '.vis-srcs .vis-src b');
  ok(JSON.stringify(onHome) === JSON.stringify(SOURCES), `home draws ${onHome.length}: ${onHome.join(', ')}`);
  ok(JSON.stringify(onProduct) === JSON.stringify(SOURCES), `what it does draws ${onProduct.length}: ${onProduct.join(', ')}`);
  ok(JSON.stringify(onHome) === JSON.stringify(onProduct), 'and the two are the same list, in the same order');

  await b.close();
  console.log(bad ? `\n  ${bad} THING(S) WRONG WITH THE TWO NEW FEATURES\n` : '\n  both new features say they are new, everywhere they appear\n');
  process.exit(bad ? 1 : 0);
})();
