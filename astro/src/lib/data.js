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
