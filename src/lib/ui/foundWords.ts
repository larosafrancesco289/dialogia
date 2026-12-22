// Module: ui/foundWords
// Responsibility: Where on the page the words of a search are, inside the message it found,
// and marking them there. The words themselves are left alone: React owns their nodes.

import { tokenizeQuery } from '@/lib/messages/search';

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

/**
 * Draws a mark over the words, inside `card`, and keeps it on them if the card's size changes
 * (maths settling, a phone turned). Returns the way to take it off. Boxes of its own rather
 * than a CSS highlight, which Safari does not draw on text that cannot be selected, as a
 * message's cannot on a phone.
 */
export function markWords(card: HTMLElement, words: Range): () => void {
  const mark = document.createElement('div');
  mark.className = 'found-words';
  mark.ariaHidden = 'true';
  mark.dataset.marks = words.toString();
  const place = () => {
    const origin = card.getBoundingClientRect();
    mark.replaceChildren(
      ...[...words.getClientRects()].map(({ left, top, width, height }) => {
        const box = document.createElement('span');
        box.style.left = `${left - origin.left}px`;
        box.style.top = `${top - origin.top}px`;
        box.style.width = `${width}px`;
        box.style.height = `${height}px`;
        return box;
      }),
    );
  };
  place();
  card.append(mark);
  const observer = new ResizeObserver(place);
  observer.observe(card);
  return () => {
    observer.disconnect();
    mark.remove();
  };
}
