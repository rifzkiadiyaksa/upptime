import {
  createContext,
  startTransition,
  memo,
  useMemo,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import type { Translations } from "./types";
import { useI18n } from "./i18n";
import { get } from "./lib/api";
export type HistoryRange = "90d";
export type HistoryBucket = {
  at: string;
  healthy: number;
  failed: number;
  degraded: number;
  planned: number;
  unknown: number;
  responseSum: number;
  responseCount: number;
};
type History = {
  range: HistoryRange;
  from: string;
  to: string;
  stepMs: number;
  count: number;
  services: { id: string; buckets: HistoryBucket[] }[];
};
export const RANGE_LABELS = {
  "90d": "90 days",
};
const Context = createContext<{
  range: HistoryRange;
  data: History | null;
  error: boolean;
  reload: () => void;
}>({
  range: "90d",
  data: null,
  error: false,
  reload: () => {},
});
export const useHistoryRange = () => useContext(Context);
export function HistoryProvider({ children }: { children: ReactNode }) {
  const range: HistoryRange = "90d";
  const [data, setData] = useState<History | null>(null),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setData(null);
    setError(false);
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await get<History>("/history?range=" + range);
        if (next.range !== range || !Array.isArray(next.services))
          throw Error("Invalid history");
        if (active) {
          startTransition(() => {
            setData(next);
            setError(false);
          });
        }
      } catch {
        if (active) setError(true);
      }
    };
    load();
    const timer = setInterval(load, 60000);
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [range, retry]);
  return (
    <Context.Provider
      value={{
        range,
        data: data?.range === range ? data : null,
        error,
        reload: () => setRetry((n) => n + 1),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function HistoryNotice() {
  const { t } = useI18n(),
    { error, reload } = useHistoryRange();
  if (!error) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
      <span>{t("Availability history could not be loaded.")}</span>
      <Button type="button" size="sm" variant="outline" onClick={reload}>
        {t("Retry")}
      </Button>
    </div>
  );
}
type HistoryCell = { at: string; state: string; label: string };
// Hover uses the browser's native title tooltip. Scrolling beneath a stationary
// pointer must not trigger React updates for each day that passes under it.
const HistoryBars = memo(function HistoryBars({
  cells,
  label,
  locale,
  onSelect,
}: {
  cells: HistoryCell[];
  label: string;
  locale: string;
  onSelect: (index: number | null) => void;
}) {
  const [focused, setFocused] = useState(-1);
  return (
    <div
      className="trust-uptime-bars flex gap-px sm:gap-0.5"
      role="group"
      aria-label={label}
    >
      {cells.map((cell, index) => (
        <button
          type="button"
          key={cell.at}
          className={"uptime-cell " + cell.state}
          tabIndex={
            index === (focused < 0 ? cells.length - 1 : focused) ? 0 : -1
          }
          aria-label={cell.label}
          title={cell.label}
          onFocus={() => onSelect(index)}
          onBlur={() => onSelect(null)}
          onClick={() => onSelect(index)}
          onKeyDown={(event) => {
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
              return;
            event.preventDefault();
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? cells.length - 1
                  : Math.max(
                      0,
                      Math.min(
                        cells.length - 1,
                        index +
                          (event.key === "ArrowRight" ? 1 : -1) *
                            (locale === "ar-SA" ? -1 : 1),
                      ),
                    );
            setFocused(next);
            (
              event.currentTarget.parentElement?.children[next] as HTMLElement
            )?.focus();
          }}
        />
      ))}
    </div>
  );
});
export const Uptime = memo(
  function Uptime({
    service,
  }: {
    service: { id: string; name: string; translations?: Translations };
  }) {
    const { t, locale, content } = useI18n(),
      { data, range, error } = useHistoryRange(),
      [tip, setTip] = useState<number | null>(null);
    const buckets =
      data?.services.find((s) => s.id === service.id)?.buckets || [];
    useEffect(() => {
      setTip(null);
    }, [range]);
    const { count, cells, availabilityLabel } = useMemo(() => {
      const healthy = buckets.reduce((n, b) => n + b.healthy, 0),
        failed = buckets.reduce((n, b) => n + b.failed + b.degraded, 0),
        count = buckets.reduce(
          (n, b) =>
            n + b.healthy + b.failed + b.degraded + b.planned + b.unknown,
          0,
        ),
        availability =
          healthy + failed ? (100 * healthy) / (healthy + failed) : null;
      const formatter = new Intl.DateTimeFormat(locale, {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
      const labels = [
        ["healthy", t("Operational")],
        ["failed", t("Service disruption")],
        ["degraded", t("Degraded")],
        ["planned", t("Maintenance")],
        ["unknown", t("Unconfirmed")],
      ] as const;
      const cells = buckets.map((b) => {
        const total = b.healthy + b.failed + b.degraded + b.planned + b.unknown;
        const state = !total
          ? "empty"
          : b.failed
            ? "outage"
            : b.degraded
              ? "degraded"
              : b.unknown
                ? "unknown"
                : b.planned
                  ? "maintenance"
                  : "operational";
        const label =
          formatter.format(new Date(b.at)) +
          " UTC · " +
          (total
            ? labels.map(([key, label]) => label + ": " + b[key]).join(" / ")
            : t("No measured history"));
        return { at: b.at, state, label };
      });
      const availabilityLabel =
        availability === null
          ? t("No measured history")
          : new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(
              availability,
            ) +
            "% " +
            t("sample availability");
      return { count, cells, availabilityLabel };
    }, [buckets, locale, t]);
    if (!data)
      return (
        <div className="flex flex-col gap-2" aria-busy={!error}>
          {!error ? (
            <Skeleton className="h-6 w-full" />
          ) : (
            <p className="text-xs text-muted-foreground">
              {t("History unavailable")}
            </p>
          )}
        </div>
      );
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <HistoryBars
          cells={cells}
          locale={locale}
          label={content(service, "name") + " · " + t(RANGE_LABELS[range])}
          onSelect={setTip}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{t("90 days")}</span>
          <span className="tabular-nums">{availabilityLabel}</span>
          <span>{t("Now")}</span>
        </div>
        <p
          className="min-h-4 truncate text-xs text-muted-foreground"
          aria-live="off"
        >
          {tip !== null && cells[tip]
            ? cells[tip].label
            : count + " " + t("Recorded checks") + " · UTC"}
        </p>
      </div>
    );
  },
  (previous, next) =>
    previous.service.id === next.service.id &&
    previous.service.name === next.service.name &&
    previous.service.translations === next.service.translations,
);
