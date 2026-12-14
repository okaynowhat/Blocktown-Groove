import type { Lang } from '../save/schema';
import { en, et, type StringKey } from './strings';

const tables: Record<Lang, Record<StringKey, string>> = { en, et };

export function format(template: string, args: readonly (string | number)[]): string {
  return template.replace(/\{(\d+)\}/g, (m, i: string) => {
    const v = args[Number(i)];
    return v === undefined ? m : String(v);
  });
}

export function translate(lang: Lang, key: StringKey, ...args: (string | number)[]): string {
  return format(tables[lang][key], args);
}

/** Estonian if the browser prefers it, English otherwise. */
export function detectLang(languages: readonly string[]): Lang {
  for (const l of languages) {
    const base = l.toLowerCase().split('-')[0];
    if (base === 'et') return 'et';
    if (base === 'en') return 'en';
  }
  return 'en';
}
