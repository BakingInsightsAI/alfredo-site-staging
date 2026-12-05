/* Everything the pages are built from, exported by tools/export.py from
   build.py's own pipeline so both builds read the same values: the YAML,
   with the FAQ braces resolved, plus the structured data and the
   canonical URL for each page.

   The aliases are the ones the jinja templates set, under the same names,
   so the two builds can be read side by side:

     it = home.intro     ap = home.app      pr = home.price
     h  = pages.honesty  pl = pilot.places  f  = faq            */
import content from './content.json';

export const { site, home, product, pages, pilot, record, faq } = content.data;
export const perPage = content.pages;

/* Copy that differs between the published site at the root and this
   rebuild. Both are built from the same YAML, and the root is frozen
   byte for byte, so wording that has moved on lives in a `next` block
   that build.py never reads and these pages prefer. When /next/ becomes
   the site, each value moves up into its own key and this goes. */
const take = (o, k) => (o && o[k] !== undefined ? o[k] : undefined);
export const nx = {
  cta: take(site.next, 'cta_label') ?? site.cta.label,
  navCta: take(site.next, 'nav_cta_label') ?? site.nav_cta.label,
  reply: take(site.next, 'cta_reply') ?? '',
  foundingSupport: take(site.next, 'founding_support') ?? site.founding.support,
  foundingLock: take(site.next, 'founding_lock') ?? '',
  pilot: pilot.next || {},
  record: record.next || {},
  /* One card title reads as an instruction to stop something the owner may
     have good reason to do. Renamed for /next/ only, because home.yaml feeds
     the published site too, and renamed HERE rather than at each of the three
     places the card is drawn, which is how the first attempt at this left the
     old words on the home page. */
  cardTitle: (t) => {
    const from = (product.next || {}).weekly_card_title_from;
    const to = (product.next || {}).weekly_card_title_to;
    return (from && to && t === from) ? to : t;
  },
  pricing: (pages.next && pages.next.pricing) || {},
  honesty: (pages.next && pages.next.honesty) || {},
  product: product.next || {},
  faqAnswer: (q, a) => ((faq.next && faq.next.answers && faq.next.answers[q]) ?? a),
  /* The order the questions read in on /next/. The root keeps faq.yaml's own
     order, because faq.yaml feeds both sites. A question missing from the list
     keeps its place at the end rather than disappearing. */
  faqOrder: (entries) => {
    const want = (faq.next && faq.next.order) || null;
    if (!want) return entries;
    const at = (q) => { const i = want.indexOf(q); return i === -1 ? want.length : i; };
    return entries.slice().sort((a, b) => at(a.q) - at(b.q));
  },
};
