import { createContext, useContext, useState } from 'react';
import { getStrings, type SupportedLocale } from '@mandimitra/domain';

interface LocaleContextValue {
  locale: SupportedLocale;
  setLocale: (loc: SupportedLocale) => void;
  t: ReturnType<typeof getStrings>;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'en',
  setLocale: () => {},
  t: getStrings('en'),
});

const LOCALE_KEY = 'mandimitra_locale_v1';

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<SupportedLocale>(() => {
    const saved = localStorage.getItem(LOCALE_KEY);
    return saved === 'hi' || saved === 'bn' ? saved : 'en';
  });

  const setLocale = (loc: SupportedLocale) => {
    localStorage.setItem(LOCALE_KEY, loc);
    setLocaleState(loc);
  };

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t: getStrings(locale) }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}
