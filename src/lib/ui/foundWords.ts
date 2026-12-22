// Module: ui/foundWords
// Responsibility: Where on the page the words of a search are, inside the message it found,
// and marking them there. The page itself is not changed: React owns its nodes.

import { tokenizeQuery } from '@/lib/messages/search';

/** Styled in styles/components/message.css. */
const HIGHLIGHT = 'found-words';
/** On the page, but not part of what the message says. */
const NOT_WORDS = 'button, .sr-only, .katex-mathml, [aria-hidden="true"]';
const BLOCK = 'p, li, td, th, pre, blockquote, h1, h2, h3, h4, h5, h6, div';

/** Lowercase, and as long as it was, so a place in it is a place in the page. */
const lower = (text: string) => {
  const lowered = text.toLowerCase();
  return lowered.length === text.length ? lowered : text;
};

/** The first place in `root` that has the words as typed, else the first that has one of them. */
export function findWords(root: Element, query: string): Range | undefined {
  const pieces: { node: Text; start: number }[] = [];
  let text = '';
  let block: Element | null | undefined;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.parentElement?.closest(NOT_WORDS)) continue;
    const within = node.parentElement?.closest(BLOCK);
    // The end of one paragraph and the start of the next are not one word.
    if (within !== block) text += '\n';
    block = within;
    pieces.push({ node, start: text.length });
    text += lower(node.data);
  }

  const phrase = lower(query.trim().replace(/\s+/g, ' '));
  const [first] = [phrase, ...tokenizeQuery(query)]
    .map((words, rank) => ({ words, at: text.indexOf(words), whole: rank === 0 }))
    .filter(({ words, at }) => words && at >= 0)
    .sort((a, b) => Number(b.whole) - Number(a.whole) || a.at - b.at);
  if (!first) return undefined;

  const range = document.createRange();
  const place = (at: number) => {
    const piece = pieces.findLast(({ start }) => start <= at)!;
    return [piece.node, Math.min(at - piece.start, piece.node.length)] as const;
  };
  range.setStart(...place(first.at));
  // From the last letter, or a match ending where a node does would end in the next one.
  const [node, offset] = place(first.at + first.words.length - 1);
  range.setEnd(node, offset + 1);
  return range;
}

/** Marks the words where the browser can (from Safari 17.2, Chrome 105, Firefox 140). */
export function markWords(range: Range) {
  if (typeof Highlight !== 'undefined') CSS.highlights.set(HIGHLIGHT, new Highlight(range));
}

export function unmarkWords() {
  if (typeof Highlight !== 'undefined') CSS.highlights.delete(HIGHLIGHT);
}
