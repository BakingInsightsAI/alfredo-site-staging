/* Where the files both builds share actually sit.

   The preview is published at /alfredo-site-staging/next/ and the current
   site at /alfredo-site-staging/. The photographs, the fonts, the logos
   and the three stylesheets belong to both, so this build points up one
   level at the copies that are already there rather than committing a
   second set of forty images.

   On the day the preview becomes the site, this is the one line that
   changes: SHARED becomes the empty string. */
export const SHARED = '../';

export const asset = (p) => SHARED + p.replace(/^\.?\//, '');
