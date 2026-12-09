import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CardDefinition } from '../engine/types';
import cardDescriptions from './card-descriptions.en.json';
import cardDetails from './card-details.en.json';
import menu from './menu.en.json';

export type Locale = 'th' | 'en';
export const localeKey = 'arcane-ui-language';
const labels: Readonly<Record<string, string>> = { ...menu, ...cardDetails };
const descriptions: Readonly<Record<string, string>> = cardDescriptions;
export const translate = (locale: Locale, th: string, en?: string) =>
  locale === 'en' ? en ?? (Object.prototype.hasOwnProperty.call(labels, th) ? labels[th] : th) : th;

export function cardText(locale: Locale, card: CardDefinition) {
  return {
    name: locale === 'en' ? card.nameEn || card.name : card.name,
    description: locale === 'en' && Object.prototype.hasOwnProperty.call(descriptions, card.id)
      ? descriptions[card.id]
      : card.description,
  };
}

const LocaleContext = createContext<{ locale: Locale; setLocale: (locale: Locale) => void }>({
  locale: 'th', setLocale: () => {},
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(() => {
    try { return localStorage.getItem(localeKey) === 'en' ? 'en' : 'th'; }
    catch { return 'th'; }
  });
  useEffect(() => {
    document.documentElement.lang = locale;
    try { localStorage.setItem(localeKey, locale); } catch { /* session only */ }
  }, [locale]);
  return <LocaleContext.Provider value={{ locale, setLocale }}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const { locale, setLocale } = useContext(LocaleContext);
  return { locale, setLocale, t: (th: string, en?: string) => translate(locale, th, en) };
}
