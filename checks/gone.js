/* The wording v36 took off the site is off the site.

   Phases 2 and 5 of v36 replaced thirty odd strings: lines that were
   untrue, lines left over from a shape the site no longer has, and
   headings that named the furniture instead of what a reader gets. A
   replacement is only done when the old string is nowhere, and "nowhere"
   on this site means more than the twelve pages: a sentence can survive
   in the structured data a page carries, in llms.txt, or in a key the
   templates still read.

   So this reads the built output itself, every page plus the three
   machine files, as text. No browser: a string hidden inside a JSON-LD
   block or inside a data attribute is exactly the kind that gets missed,
   and a browser would not show it to us.

   Each entry says what it became, so a failure reads as the change that
   did not land rather than as a string nobody recognises.

       node checks/gone.js                                        */
const fs = require('fs');
const path = require('path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const { pages: ALL_PAGES } = require('./pages.js');

/* The "Now" column of both tables, in the prompt's own order. */
const GONE = [
  /* phase 2: wording that was untrue or left over */
  ['which is what the panel beside this shows.', 'as in the examples below.'],
  ['An illustrative drawing of the same kind of work. The figure beside it is real.',
   'These three are illustrative examples. The 57 is real.'],
  ['Every example on this website is labeled. The one real result, 57 ingredient cost errors on day one, is marked as real.',
   'Every example on this website is labeled, and real results are marked as real.'],
  ['for a fraction of the cost.', 'for less than buying separate tools.'],
  ['on the demo call', 'on the call'],
  ['You request a demo', 'You request a call'],
  ['Request a demo', 'Request a call'],
  /* phase 5: headings, labels and buttons */
  ['One place that sees the whole business.', 'See what is behind your sales.'],
  ['See how it thinks', 'See a sample week'],
  ['Everything Alfredo does, in one place.', 'Know what to try this week.'],
  ['Four jobs, one place.', 'More guests, more sales, better margins.'],
  ['The full list, in one look.', 'Everything included.'],
  ['The full picture', 'Includes recipe costing'],
  ['What the same ground costs elsewhere', 'What separate tools cost'],
  ['We do not make up numbers.', 'Every number has a source.'],
  ['Every suggestion you try stays on the record, with the date you chose and an honest answer.',
   'Your own records, or public information about places near by. ...'],
  ['Pending means pending', 'We say when it is too early'],
  ['Verdicts, not victory laps', 'We report what failed'],
  ['No peeking', 'No early results'],
  ['Why Alfredo exists.', 'Spend more time with your guests.'],
  ['Early, and honest about it.', 'Where we are today.'],
  ['Different places. The same ambition to do better.', 'Built for your kind of place.'],
  ['Alfredo for independent restaurants', 'Bring more guests into your restaurant'],
  ['Alfredo for independent bars', 'Fill more seats at your bar'],
  ['Alfredo for breweries and taprooms', 'Know which pours to feature'],
  ['Alfredo for independent cafes', 'Know what to feature and pair'],
  ['Alfredo for independent bakeries', 'Know what to bake and feature'],
  ['Alfredo for food trucks', 'Know what sells best from your truck'],
];

/* Two of these survive on purpose, and each one says why.

   The About page's meta description opens "Why Alfredo exists, ..." and
   v36 says every title tag and meta description stays word for word, so
   search wording does not change. The h1 it used to match is gone; the
   description is not the h1 and never was.

   The clip's "Demo Taproom and Kitchen" is a made up business name, not
   the word "demo" meaning the call, so the Request a demo sweep leaves
   it alone. It is not in the list above, but the staging form subject
   is, so the subject line is named here too: it is not visitor facing
   and CLAUDE.md rule 12 forbids touching it. */
const ALLOWED = [
  { text: 'Why Alfredo exists', where: /^(index|product|pricing|honesty|pilot|faq|restaurants|bars|breweries|cafes|bakeries|food-trucks)\.html$/,
    only: /<meta name="description"[^>]*>|"description":/,
    why: 'the About meta description, which v36 keeps word for word' },
];

let bad = 0;
const ok = (good, words) => { if (!good) bad++; console.log(`    ${good ? 'pass' : 'FAIL'}  ${words}`); };

const FILES = [...ALL_PAGES(), 'llms.txt', 'sitemap.xml', 'robots.txt'];

console.log('\n  THE WORDING v36 REPLACED');
const read = {};
for (const f of FILES) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) { ok(false, `${f} is missing from the build`); continue; }
  read[f] = fs.readFileSync(p, 'utf8');
}
ok(Object.keys(read).length === FILES.length, `${Object.keys(read).length} built files read`);

for (const [old, now] of GONE) {
  const hits = [];
  for (const [f, text] of Object.entries(read)) {
    let at = text.indexOf(old);
    while (at >= 0) {
      /* Allow a survival only where an entry above names it, and only
         on the line it names. */
      const line = text.slice(Math.max(0, text.lastIndexOf('\n', at)), text.indexOf('\n', at) < 0 ? undefined : text.indexOf('\n', at));
      const waived = ALLOWED.some((a) => old.includes(a.text) && a.where.test(f) && a.only.test(line));
      if (!waived) { hits.push(f); break; }
      at = text.indexOf(old, at + old.length);
    }
  }
  ok(hits.length === 0, `"${old.slice(0, 54)}" is gone, now "${now.slice(0, 34)}"` +
     (hits.length ? `, BUT it is still in: ${[...new Set(hits)].join(', ')}` : ''));
}

console.log(bad ? `\n  ${bad} STRING(S) v36 SHOULD HAVE REPLACED ARE STILL THERE\n` : '\n  every line v36 replaced is off the built site\n');
process.exit(bad ? 1 : 0);
