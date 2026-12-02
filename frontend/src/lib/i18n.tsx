/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState } from 'react';
import { useSystemStatus } from './SystemStatusContext';

export type SupportedLanguage = 'en' | 'hi';

export interface LanguageContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  hindiPublished: boolean;
  hindiUnpublishedNotice: string | null;
  t: (key: TranslationKey, fallback: string) => string;
}

export type TranslationKey =
  | 'nav_dashboard'
  | 'nav_alerts'
  | 'nav_flood'
  | 'nav_landslide'
  | 'nav_map'
  | 'nav_exposure'
  | 'nav_history'
  | 'nav_safety'
  | 'nav_helplines'
  | 'nav_about'
  | 'emergency_bar_text'
  | 'footer_disclaimer'
  | 'stale_warning'
  | 'alerts_unavailable';

const APPROVED_HI_STRINGS: Record<TranslationKey, string> = {
  nav_dashboard: 'डैशबोर्ड',
  nav_alerts: 'चेतावनियाँ',
  nav_flood: 'बाढ़',
  nav_landslide: 'भूस्खलन',
  nav_map: 'मानचित्र',
  nav_exposure: 'संभावित प्रभाव',
  nav_history: 'इतिहास',
  nav_safety: 'सुरक्षा',
  nav_helplines: 'हेल्पलाइन',
  nav_about: 'परिचय',
  emergency_bar_text: 'आपातकाल? 112 पर कॉल करें। NIRVYX कोई आधिकारिक चेतावनी सेवा नहीं है।',
  footer_disclaimer:
    'NIRVYX वीआईटी भोपाल विश्वविद्यालय का एक छात्र प्रोजेक्ट है और यह किसी भी सरकारी एजेंसी से संबद्ध या समर्थित नहीं है।',
  stale_warning:
    'इस क्षेत्र के लिए कोई हालिया उपग्रह अवलोकन उपलब्ध नहीं है। इसका अर्थ यह नहीं है कि क्षेत्र सुरक्षित है।',
  alerts_unavailable: 'जानकारी उपलब्ध नहीं है, कृपया आधिकारिक स्रोत देखें।',
};

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { publicConfig } = useSystemStatus();
  const [language, setLanguage] = useState<SupportedLanguage>('en');

  // Machine-drafted Hindi stays unpublished on public UI until approved on the server.
  const hindiPublished = Boolean(publicConfig?.hindi_published);
  const hindiUnpublishedNotice =
    language === 'hi' && !hindiPublished
      ? 'हिन्दी अनुवाद मशीनी ड्राफ्ट है और मानवीय समीक्षा के बिना अप्रकाशित है। English text is shown until approved by the team.'
      : null;

  const t = (key: TranslationKey, fallback: string): string => {
    if (language === 'hi' && hindiPublished) {
      return APPROVED_HI_STRINGS[key] || fallback;
    }
    return fallback;
  };

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        hindiPublished,
        hindiUnpublishedNotice,
        t,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: 'en',
      setLanguage: () => {},
      hindiPublished: false,
      hindiUnpublishedNotice: null,
      t: (_key, fallback) => fallback,
    };
  }
  return ctx;
}
