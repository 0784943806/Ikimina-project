import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import rw from './locales/rw.json';

export const LANGUAGE_KEY = 'ibimina_language';
export const SUPPORTED_LANGUAGES = ['en', 'rw'];

function storedLanguage() {
  const stored = typeof window === 'undefined' ? null : window.localStorage.getItem(LANGUAGE_KEY);
  return SUPPORTED_LANGUAGES.includes(stored) ? stored : 'en';
}

const initialLanguage = storedLanguage();

i18next.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    rw: { translation: rw }
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  supportedLngs: SUPPORTED_LANGUAGES,
  interpolation: { escapeValue: false },
  returnNull: false
});

i18next.on('languageChanged', (language) => {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
  if (typeof window !== 'undefined' && SUPPORTED_LANGUAGES.includes(language)) {
    window.localStorage.setItem(LANGUAGE_KEY, language);
  }
});

if (typeof document !== 'undefined') document.documentElement.lang = initialLanguage;

export default i18next;
