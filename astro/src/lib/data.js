/* Everything the pages are built from, exported by tools/export.py from
   build.py's own pipeline so both builds read the same values: the YAML,
   with the FAQ braces resolved, plus the structured data and the
   canonical URL for each page.

   The aliases are the ones the jinja templates set, under the same names,
   so the two builds can be read side by side:

     it = home.intro     ap = home.app      pr = home.price
     h  = pages.honesty  pl = pilot.places  f  = faq            */
import content from './content.json';

/* v21 replaced every illustrative finding on the site. There are a lot of
   them and they are nested, so rather than wiring each one at the place it is
   read, the new values are written under `next.v21` at the SAME SHAPE as the
   data they replace and merged here. The root build never looks at `next`, so
   the published site stays frozen while this one moves.

   A list replaces its old list whole rather than merging item by item, because
   a partially merged list of findings would read as half of one set and half
   of another. Chapters are the exception: they are a list the pages look up by
   id, so they are overridden by id and not by position, which means a chapter
   added or reordered later cannot silently rewrite its neighbour.

   When /next/ becomes the site these values move up into their own keys and
   this goes with them. */
const merge = (base, over) => {
  if (over === undefined) return base;
  if (over === null || Array.isArray(over) || typeof over !== 'object') return over;
  const out = Object.assign({}, base);
  for (const k of Object.keys(over)) out[k] = merge(base ? base[k] : undefined, over[k]);
  return out;
};
const v21 = (o) => {
  const over = o && o.next && o.next.v21;
  if (!over) return o;
  const out = merge(o, over);
  if (over.chapters_by_id && Array.isArray(o.chapters)) {
    out.chapters = o.chapters.map((c) => merge(c, over.chapters_by_id[c.id]));
    delete out.chapters_by_id;
  }
  return out;
};
const raw = content.data;
export const site = v21(raw.site);
export const home = v21(raw.home);
export const product = v21(raw.product);
export const pages = v21(raw.pages);
export const pilot = v21(raw.pilot);
export const record = v21(raw.record);
export const faq = v21(raw.faq);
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
