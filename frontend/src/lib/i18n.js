import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../locales/en.json';
import bn from '../locales/bn.json';
import banglish from '../locales/banglish.json';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'bn', label: 'বাংলা', shortLabel: 'বাং' },
  { code: 'banglish', label: 'Banglish', shortLabel: 'Bng' },
];

const savedLang =
  typeof window !== 'undefined' ? localStorage.getItem('gramin_lang') || 'en' : 'en';

const initialLang = ['en', 'bn', 'banglish'].includes(savedLang) ? savedLang : 'en';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    bn: { translation: bn },
    banglish: { translation: banglish },
  },
  lng: initialLang,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export function setAppLanguage(lang) {
  const normalized = ['en', 'bn', 'banglish'].includes(lang) ? lang : 'en';
  i18n.changeLanguage(normalized);
  if (typeof window !== 'undefined') {
    localStorage.setItem('gramin_lang', normalized);
  }
}

export default i18n;
