/* The words in the YAML that must still be on the page.

   The old version of this compared the rebuild against the site at the
   root, string for string. That question died with v15: the two are
   different sites now, and a diff between them would be noise.

   The idea behind it is the one worth keeping. The content lives in
   src/data/*.yaml, the pages are supposed to render it, and the way a
   rebuild loses something is quietly: a key stops being read and the
   sentence it held is simply gone, with nothing failing.

   So this takes the YAML, through the same export the pages read, and
   asks each page for the text it is supposed to be showing. Every
   entry below is a path into that content and the page that has to
   carry it. A path that resolves to a list means every item in the
   list has to be there.

       node checks/parity.js
       BASE=.../next/ node checks/parity.js                            */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const EXE = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const BASE = process.env.BASE || 'http://127.0.0.1:8806/alfredo-site-staging/next/';
const CONTENT = process.env.CONTENT ||
  path.join(__dirname, '..', 'astro', 'src', 'lib', 'content.json');

/* Which of the YAML's words each page is responsible for. */
const MUST = {
  'index.html': [
    'home.v15.intro_word', 'home.v15.lede', 'home.v15.cta_call', 'home.v15.cta_think',
    'home.proof.claim', 'home.v15.scene_heading', 'home.v15.scene_say',
    'home.v15.brain_line', 'home.v15.close_lead', 'home.v15.price_line',
    'home.v15.sources[].name', 'home.v15.sources[].line',
    'site.founding.body', 'site.founding.audience',
  ],
  'product.html': [
    'product.intro.heading', 'product.intro.lede', 'product.demo_note',
    'product.chapters[].name', 'product.chapters[].heading', 'product.chapters[].body',
    'product.ask.heading', 'product.ask.body', 'product.ask.note', 'product.ask.question',
    'product.close.heading', 'product.close.body',
    'pages.honesty.verdicts[].word', 'pages.honesty.verdicts[].meaning',
    'home.proof.day_one',
  ],
  'honesty.html': [
    'pages.honesty.heading', 'pages.honesty.subline', 'pages.honesty.promises_heading',
    'pages.honesty.promises[].name', 'pages.honesty.promises[].body',
    'pages.honesty.verdicts[].word', 'pages.honesty.verdicts_close',
    'pages.honesty.real.heading', 'pages.honesty.real.body', 'pages.honesty.real.note',
    'pages.honesty.bridge_heading', 'pages.honesty.bridge',
    'pages.honesty.quotes[].quote', 'pages.honesty.examples_note',
    'record.heading', 'record.intro', 'record.rows[].action', 'record.rows[].note',
  ],
  'pricing.html': [
    'pages.pricing.heading', 'pages.pricing.lede', 'pages.pricing.heading_note',
    'pages.pricing.tiers[].name', 'pages.pricing.tiers[].who', 'pages.pricing.tiers[].price',
    'pages.pricing.tiers[].features[]',
    'pages.pricing.compare_heading', 'pages.pricing.compare_rows[]',
    'pages.pricing.compare_note', 'pages.pricing.compare_soft', 'pages.pricing.compare_gold',
    'pages.pricing.faq[].q', 'pages.pricing.faq[].a',
    'pages.pricing.cta_heading', 'pages.pricing.cta_body',
    /* the price lock line lives on this page and no other */
    'site.founding.support',
  ],
  'pilot.html': [
    'pilot.subhead', 'pilot.hero_line', 'pilot.brand_line',
    'pilot.built_heading', 'pilot.built_body', 'pilot.how_heading', 'pilot.how_body',
    'pilot.how_close', 'pilot.where_heading', 'pilot.where[]',
    'pilot.form_heading', 'pilot.form_lede', 'pilot.form_pos_note',
    'pilot.form_locations.legend', 'pilot.form_locations.choices[]',
    'pilot.places.heading', 'pilot.places.cards[].label', 'pilot.places.trucks',
    'site.getting_started.heading', 'site.getting_started.steps[].name', 'site.getting_started.steps[].body',
  ],
  'faq.html': [
    'faq.heading', 'faq.lede', 'faq.sections[].heading',
    'faq.entries[].q', 'faq.entries[].a',
    'faq.cta_heading', 'faq.cta_body',
  ],
};

/* Every page carries these. */
const EVERYWHERE = ['site.footer_line', 'site.plain_sentence', 'site.contact.email'];

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();

/* Resolve a path like a.b[].c into every string it names. */
function pick(root, spec) {
  let nodes = [root];
  for (const step of spec.split('.')) {
    const list = step.endsWith('[]');
    const key = list ? step.slice(0, -2) : step;
    const next = [];
    for (const n of nodes) {
      if (n === undefined || n === null) continue;
      const v = key ? n[key] : n;
      if (v === undefined || v === null) continue;
      if (list && Array.isArray(v)) next.push(...v); else next.push(v);
    }
    nodes = next;
  }
  return nodes.flat(9).filter((x) => typeof x === 'string' && x.trim().length > 2).map(flat);
}

(async () => {
  if (!fs.existsSync(CONTENT)) {
    console.log(`\n  CANNOT READ ${CONTENT}. Run astro/tools/export.py first.`);
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(CONTENT, 'utf8')).data;
  const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--headless=new'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const pg = await ctx.newPage();

  let checked = 0;
  for (const [page, specs] of Object.entries(MUST)) {
    const r = await pg.goto(BASE + page, { waitUntil: 'networkidle' });
    if (!r || r.status() !== 200) {
      console.log(`\n  CANNOT READ ${BASE}${page}: HTTP ${r ? r.status() : 'no response'}`);
      process.exit(1);
    }
    await pg.waitForTimeout(400);
    /* Everything the page says, including what is behind a disclosure:
       a question whose answer is in a closed details is still on the
       page, and innerText alone would not see it. */
    const text = flat(await pg.evaluate(() => {
      document.querySelectorAll('details').forEach((d) => { d.open = true; });
      return document.body.innerText;
    }));

    const missing = [];
    let n = 0;
    for (const spec of specs.concat(EVERYWHERE)) {
      const wanted = pick(data, spec);
      if (!wanted.length) { missing.push(`${spec} resolves to nothing in the YAML`); continue; }
      for (const w of wanted) {
        n++;
        if (!text.includes(w)) missing.push(`${spec}: "${w.slice(0, 56)}"`);
      }
    }
    checked += n;
    ok(missing.length === 0,
       `${page.padEnd(13)} ${n} string(s) from the YAML${missing.length ? ', MISSING ' + missing.length + ': ' + missing.slice(0, 3).join(' | ') : ', every one of them on the page'}`);
  }

  await b.close();
  console.log(`\n  ${checked} strings checked against the YAML the pages are built from`);
  console.log(bad ? `\n  ${bad} PAGE(S) ARE MISSING WORDS THEY SHOULD CARRY` : '\n  every page still says what its YAML says');
  process.exit(bad ? 1 : 0);
})();
