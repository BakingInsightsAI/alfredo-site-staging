/* Where the files both builds share actually sit.

   This build was once a preview at /alfredo-site-staging/next/, beside the
   site at /alfredo-site-staging/, and it pointed one level up at the
   photographs, fonts and logos that were already there rather than
   committing a second set of forty images.

   It is the site now and sits in the same folder as them, so the prefix is
   empty. The same change was made in v15.css, where the four @font-face
   rules pointed at '../fonts/'. */
export const SHARED = '';

export const asset = (p) => SHARED + p.replace(/^\.?\//, '');

/* A sentence split into the six industry words and the text between
   them, so each word can be the link to its own page.

   This was the footer's alone until v29. It is three sentences now, in
   the footer, the home page hero and one answer on the questions page,
   and all three split the same way for the same reason: the list is
   driven off industries.yaml rather than written out here, so a seventh
   page would link itself and a renamed one could not leave a dead word
   behind.

   The split never invents text and never drops any. Every character of
   the sentence comes back, in order, either as a part with a link or as
   a part without one, which is what lets the rendered sentence stay the
   string it was and what lets a check compare the two.

   A word the sentence does not contain is simply not linked. */
/* v36. The same split, generalised, because a word in a sentence can
   now be two things: the link to a page, or the phrase the sentence is
   really about, set at 600 so a reader who scans comes away with it.

   A mark is { text } plus either href or em. The earliest one in the
   string wins, and the longest of those, so "4 in 10 checks" is not cut
   in half by a shorter mark that starts in the same place. Each mark is
   used once: a phrase bolded twice in one block is two phrases, and the
   rule is one a block.

   Nothing is invented and nothing is dropped. Every character comes
   back in order, which is what lets checks/aicheck.py compare the
   rendered sentence against the string in the structured data. */
export const markParts = (sentence, marks) => {
  const left = (marks || []).filter((m) => m && m.text);
  const parts = [];
  let rest = String(sentence ?? '');
  while (rest) {
    let best = null;
    for (const m of left) {
      const at = rest.indexOf(m.text);
      if (at < 0) continue;
      if (!best || at < best.at || (at === best.at && m.text.length > best.text.length)) best = { at, ...m };
    }
    if (!best) { parts.push({ text: rest }); break; }
    if (best.at > 0) parts.push({ text: rest.slice(0, best.at) });
    parts.push({ text: best.text, href: best.href, em: best.em });
    left.splice(left.findIndex((m) => m.text === best.text && m.href === best.href && m.em === best.em), 1);
    rest = rest.slice(best.at + best.text.length);
  }
  return parts;
};

export const industryMarks = (pages) =>
  pages.map((p) => ({ text: p.footer_word, href: p.output })).filter((m) => m.text);

export const industryParts = (sentence, pages) => markParts(sentence, industryMarks(pages));

/* The first sentence of a paragraph, and the rest. Used where the first
   sentence answers the question on its own and carries the weight. */
export const firstSentence = (text) => {
  const s = String(text ?? '');
  const at = s.search(/[.?!]\s/);
  return at < 0 ? [s, ''] : [s.slice(0, at + 1), s.slice(at + 1)];
};
