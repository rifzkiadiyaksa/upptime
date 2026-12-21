import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { localizedContent } from "./lib/content.mjs";
import { rows } from "./catalog";
import { platformRows } from "./catalog-platform";
const translations = new Map(
  [...rows, ...platformRows].map((row) => [row[0], row]),
);
export const LANGUAGES = [
  { value: "en-US", label: "English (US)", country: "us" },
  { value: "id-ID", label: "Bahasa Indonesia", country: "id" },
];
export const translateTo = (value: string, locale: string) =>
  translations.get(value)?.[LANGUAGES.findIndex((l) => l.value === locale)] ||
  value;
const I18n = createContext({
  locale: "en-US",
  setLocale: (_value: string) => {},
  t: (value: string) => value,
  content: (record: any, field: string): string => record?.[field] || "",
});
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState("en-US");
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = "ltr";
  }, [locale]);
  const t = useCallback(
    (value: string) => translateTo(value, locale),
    [locale],
  );
  const content = useCallback(
    (record: any, field: string): string =>
      localizedContent(record, field, locale, t),
    [locale, t],
  );
  return (
    <I18n.Provider value={{ locale, setLocale, t, content }}>
      {children}
    </I18n.Provider>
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
