import { en, type LocaleDictionary } from './en';
import { hi } from './hi';
import type { LocaleCode } from '../types/cognitive';

const dictionaries: Record<LocaleCode, LocaleDictionary> = {
  en,
  hi,
};

export function getLocale(code: LocaleCode = 'en'): LocaleDictionary {
  return dictionaries[code] ?? en;
}

export { en, hi };
export type { LocaleDictionary };
