import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useI18n } from "./i18n";
import { get } from "./lib/api";
export type HistoryRange = "24h" | "7d" | "14d" | "30d";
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
  "24h": "24 hours",
  "7d": "7 days",
  "14d": "14 days",
  "30d": "30 days",
};
const Context = createContext<{
  range: HistoryRange;
  setRange: (r: HistoryRange) => void;
  data: History | null;
  error: boolean;
  reload: () => void;
}>({
  range: "24h",
  setRange: () => {},
  data: null,
  error: false,
  reload: () => {},
});
export const useHistoryRange = () => useContext(Context);
export function HistoryProvider({ children }: { children: ReactNode }) {
  const [range, setRange] = useState<HistoryRange>("24h"),
    [data, setData] = useState<History | null>(null),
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
          setData(next);
          setError(false);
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
        setRange,
        data: data?.range === range ? data : null,
        error,
        reload: () => setRetry((n) => n + 1),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function HistoryControls() {
  const { t, locale } = useI18n(),
    { range, setRange, data, error, reload } = useHistoryRange();
  const options = (
    Object.entries(RANGE_LABELS) as [HistoryRange, string][]
  ).map(([value, label]) => ({ value, label: t(label) }));
  const date = (at: string) =>
    new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      ...(range === "24h"
        ? { hour: "2-digit" as const, minute: "2-digit" as const }
        : {}),
      timeZone: "UTC",
    }).format(new Date(at));
  return (
    <section
      aria-label={t("Availability period")}
      className="flex min-w-0 flex-col gap-2 border-b pb-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span id="availability-period-label" className="text-sm font-medium">
            {t("Availability period")}
          </span>
          <span className="text-xs text-muted-foreground">
            {data
              ? date(data.from) + " – " + date(data.to) + " UTC"
              : t("Applies to all services")}
          </span>
        </div>
        <Select
          items={options}
          value={range}
          onValueChange={(v) => {
            if (v && v in RANGE_LABELS) setRange(v as HistoryRange);
          }}
        >
          <SelectTrigger aria-labelledby="availability-period-label">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-xs text-muted-foreground">
        {t(
          range === "24h"
            ? "Hourly history · checks every 5 minutes"
            : "Daily history · checks every 5 minutes",
        )}
      </p>
      {error && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 text-sm"
        >
          <span>{t("Availability history could not be loaded.")}</span>
          <Button type="button" size="sm" variant="outline" onClick={reload}>
            {t("Retry")}
          </Button>
        </div>
      )}
    </section>
  );
}
export function Uptime({ service }: { service: { id: string; name: string } }) {
  const { t, locale } = useI18n(),
    { data, range, error } = useHistoryRange(),
    [tip, setTip] = useState<number | null>(null),
    [focused, setFocused] = useState(-1);
  const buckets =
    data?.services.find((s) => s.id === service.id)?.buckets || [];
  useEffect(() => {
    setTip(null);
    setFocused(-1);
  }, [range]);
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
  const healthy = buckets.reduce((n, b) => n + b.healthy, 0),
    failed = buckets.reduce((n, b) => n + b.failed + b.degraded, 0),
    count = buckets.reduce(
      (n, b) => n + b.healthy + b.failed + b.degraded + b.planned + b.unknown,
      0,
    ),
    availability =
      healthy + failed ? (100 * healthy) / (healthy + failed) : null;
  const date = (at: string) =>
    new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      ...(range === "24h"
        ? { hour: "2-digit" as const, minute: "2-digit" as const }
        : {}),
      timeZone: "UTC",
    }).format(new Date(at));
  const describe = (b: HistoryBucket) =>
    date(b.at) +
    " UTC · " +
    [
      ["healthy", "Operational"],
      ["failed", "Service disruption"],
      ["degraded", "Degraded"],
      ["planned", "Maintenance"],
      ["unknown", "Unconfirmed"],
    ]
      .map(([key, label]) => t(label) + ": " + b[key as keyof HistoryBucket])
      .join(" / ");
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div
        className="flex gap-0.5"
        role="group"
        aria-label={service.name + " · " + t(RANGE_LABELS[range])}
      >
        {buckets.map((b, i) => {
          const total =
              b.healthy + b.failed + b.degraded + b.planned + b.unknown,
            state = !total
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
          return (
            <button
              type="button"
              key={b.at}
              className={"uptime-cell " + state}
              tabIndex={
                i === (focused < 0 ? buckets.length - 1 : focused) ? 0 : -1
              }
              aria-label={
                total
                  ? describe(b)
                  : date(b.at) + " UTC · " + t("No measured history")
              }
              title={
                total
                  ? describe(b)
                  : date(b.at) + " UTC · " + t("No measured history")
              }
              onFocus={() => setTip(i)}
              onBlur={() => setTip(null)}
              onMouseEnter={() => setTip(i)}
              onMouseLeave={() => setTip(null)}
              onClick={() => setTip(i)}
              onKeyDown={(e) => {
                if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
                  return;
                e.preventDefault();
                const next =
                  e.key === "Home"
                    ? 0
                    : e.key === "End"
                      ? buckets.length - 1
                      : Math.max(
                          0,
                          Math.min(
                            buckets.length - 1,
                            i +
                              (e.key === "ArrowRight" ? 1 : -1) *
                                (locale === "ar-SA" ? -1 : 1),
                          ),
                        );
                setFocused(next);
                (
                  e.currentTarget.parentElement?.children[next] as HTMLElement
                )?.focus();
              }}
            />
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{date(data.from)}</span>
        <span className="tabular-nums">
          {availability === null
            ? t("No measured history")
            : new Intl.NumberFormat(locale, {
                maximumFractionDigits: 2,
              }).format(availability) +
              "% " +
              t("sample availability")}{" "}
          · {count} {t("Recorded checks")}
        </span>
        <span>{t("Now")}</span>
      </div>
      <p
        className="min-h-4 truncate text-xs text-muted-foreground"
        aria-live="off"
      >
        {tip !== null && buckets[tip] ? describe(buckets[tip]) : ""}
      </p>
    </div>
  );
}
