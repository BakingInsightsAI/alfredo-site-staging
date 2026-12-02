import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import fs from 'node:fs';
import yaml from 'js-yaml';

/* The YAML in ../src/data is the one source of truth for every word on
   this site. The root build reads it through jinja2; this build reads the
   same files through the loader below, so a copy change lands on both at
   once and neither can drift. No text is ever typed into a component. */
function yamlLoader() {
  return {
    name: 'alfredo-yaml',
    transform(code, id) {
      if (!id.endsWith('.yaml') && !id.endsWith('.yml')) return null;
      return { code: `export default ${JSON.stringify(yaml.load(code))};`, map: null };
    },
    load(id) {
      if (!id.endsWith('.yaml') && !id.endsWith('.yml')) return null;
      return fs.readFileSync(id.split('?')[0], 'utf8');
    },
  };
}

export default defineConfig({
  site: 'https://bakinginsightsai.github.io',

  /* The preview lives beside the current site, not over it. The root stays
     exactly as it is until the swap is approved. */
  /* Where the preview is served from. The production shaped copy is
     served from a different folder, and an island whose script URL
     points outside its own tree does not hydrate: it quietly 404s and
     the page then measures like a page with no JavaScript on it. */
  base: process.env.ASTRO_BASE || '/alfredo-site-staging/next',

  /* Written straight into the repository root as /next, which is what
     GitHub Pages serves: this repository's Pages site is the main branch
     with the built files committed. */
  outDir: '../next',

  build: {
    /* "file" keeps the URL shape the site already has: product.html, not
       product/index.html, so every existing link and every #anchor still
       works unchanged. */
    format: 'file',
    /* Not "_astro". Pages serves this repository through the built in
       Jekyll builder, which skips any directory whose name begins with an
       underscore, so the default would 404 every stylesheet and script.
       There is a .nojekyll at the root as well: belt and braces. */
    assets: 'astro-assets',
    inlineStylesheets: 'auto',
  },

  integrations: [react()],

  vite: {
    plugins: [yamlLoader()],
  },
});
