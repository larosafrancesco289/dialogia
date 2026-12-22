// Module: tutor sample words
// Responsibility: the sample lesson's catalogue. It loads with the lesson, in the language
// shown, so nobody else fetches it.

import { defineCatalogue } from '@/lib/i18n/catalogue';
import en from '@/modules/tutor/sample/words/en';

export const sampleMessages = defineCatalogue(en, {
  it: () => import('./it'),
  fr: () => import('./fr'),
  es: () => import('./es'),
  de: () => import('./de'),
  'pt-BR': () => import('./pt-BR'),
  el: () => import('./el'),
});

export type SampleWord = keyof typeof en & string;
