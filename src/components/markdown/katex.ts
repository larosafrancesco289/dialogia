// Module: markdown/katex
// Responsibility: Bundle rehype-katex together with its stylesheet so both land in
// one async chunk that is only fetched when rendered content actually contains math.

// As text, not as a file of its own. A stylesheet still on its way holds back the layout of
// whatever joins the page after it in Safari, and this one is first asked for mid-reply.
export { default as katexStyles } from 'katex/dist/katex.min.css?inline';

export { default as rehypeKatex } from 'rehype-katex';
