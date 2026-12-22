// Module: ui/composing
// Responsibility: Whether a key belongs to an input method (Japanese, Chinese, Korean), where
// Enter and Escape confirm or cancel the word being written and are not the field's.

/** Safari ends the composition first and sends its last key as keyCode 229. */
export const isComposing = (event: { isComposing: boolean; keyCode: number }) =>
  event.isComposing || event.keyCode === 229;
