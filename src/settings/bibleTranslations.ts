// The Bible translations the verse of the day can come in: bible.com's number for each (the helper
// asks bible.com for that version, helper/src/verse.ts). Each was checked to give text on 17 Dec 2026.
export interface BibleTranslation {
  id: string;
  short: string;
  name: string;
  language: 'Čeština' | 'Slovenčina' | 'English';
}

export const BIBLE_TRANSLATIONS: BibleTranslation[] = [
  { id: '509', short: 'CSP', name: 'Český studijní překlad', language: 'Čeština' },
  { id: '15', short: 'Bible21', name: 'Bible, překlad 21. století', language: 'Čeština' },
  { id: '44', short: 'BKR', name: 'Bible kralická', language: 'Čeština' },
  { id: '162', short: 'SNC', name: 'Slovo na cestu', language: 'Čeština' },
  { id: '465', short: 'SEB', name: 'Slovenský ekumenický preklad', language: 'Slovenčina' },
  { id: '644', short: 'SLB', name: 'Biblia, evanjelický preklad', language: 'Slovenčina' },
  { id: '163', short: 'SSV', name: 'Sväté písmo, katolícky preklad', language: 'Slovenčina' },
  { id: '3835', short: 'NPK', name: 'Nádej pre každého', language: 'Slovenčina' },
  { id: '111', short: 'NIV', name: 'New International Version', language: 'English' },
  { id: '59', short: 'ESV', name: 'English Standard Version', language: 'English' },
  { id: '116', short: 'NLT', name: 'New Living Translation', language: 'English' },
  { id: '1', short: 'KJV', name: 'King James Version', language: 'English' },
];

/** The short name shown in Settings' list, e.g. CSP. */
export function translationName(id: string): string {
  return BIBLE_TRANSLATIONS.find((x) => x.id === id)?.short ?? `bible.com ${id}`;
}
