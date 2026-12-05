import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { rows } from "./catalog";
import { platformRows } from "./catalog-platform";
const translations = new Map(
  [...rows, ...platformRows].map((row) => [row[0], row]),
);
export const LANGUAGES = [
  { value: "en-US", label: "English (US)", country: "us" },
  { value: "id-ID", label: "Bahasa Indonesia", country: "id" },
  { value: "zh-CN", label: "中文", country: "cn" },
  { value: "ko-KR", label: "한국어", country: "kr" },
  { value: "th-TH", label: "ไทย", country: "th" },
  { value: "ar-SA", label: "العربية", country: "sa" },
];
const I18n = createContext({
  locale: "en-US",
  setLocale: (_value: string) => {},
  t: (value: string) => value,
});
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState("en-US");
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar-SA" ? "rtl" : "ltr";
  }, [locale]);
  const t = (value: string) => {
    const index = LANGUAGES.findIndex((l) => l.value === locale);
    return translations.get(value)?.[index] || value;
  };
  return (
    <I18n.Provider value={{ locale, setLocale, t }}>{children}</I18n.Provider>
  );
}
export const useI18n = () => useContext(I18n);
export function useDate() {
  const { locale } = useI18n();
  return (value: string | null | undefined, full = false) =>
    value
      ? new Intl.DateTimeFormat(locale, {
          dateStyle: full ? "medium" : "short",
          timeStyle: "short",
          timeZoneName: undefined,
        }).format(new Date(value))
      : "—";
}
