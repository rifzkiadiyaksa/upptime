// Freshness and daily buckets intentionally use the real clock: stale measurements must never render as healthy.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock3,
  ArrowLeft,
  ArrowUpRight,
  RefreshCw,
  Search,
  Download,
  TriangleAlert,
  Server,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertTitle, AlertDescription } from "@/components/reui/alert";
import {
  Frame,
  FrameHeader,
  FrameTitle,
  FramePanel,
} from "@/components/reui/frame";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Timeline,
  TimelineItem,
  TimelineHeader,
  TimelineTitle,
  TimelineDate,
  TimelineIndicator,
  TimelineSeparator,
  TimelineContent,
} from "@/components/reui/timeline";
import {
  Shell,
  Panel,
  StateBadge,
  Loading,
  Empty,
  ErrorState,
  LABELS,
} from "./shared";
import { useI18n, useDate } from "./i18n";
import { get, downloadCsv } from "./lib/api";
import type { Service, Snapshot, Incident, Maintenance, Day } from "./types";
import { NetworkContext } from "./regional";
import { collectionDelayed, latencyBuckets } from "./lib/status-model.mjs";
function usable(s: Service) {
  return (
    s.enabled &&
    s.checkedAt &&
    Date.now() - Date.parse(s.checkedAt) < 720000 &&
    Date.parse(s.checkedAt) < Date.now() + 60000
  );
}
function current(s: Service) {
  return !s.enabled ? "paused" : usable(s) ? s.status : "unknown";
}
function availability(days: Day[] = []) {
  const healthy = days.reduce((n, d) => n + d.healthy, 0),
    failed = days.reduce((n, d) => n + d.failed + d.degraded, 0);
  return healthy + failed ? (100 * healthy) / (healthy + failed) : null;
}
export function Uptime({ service }: { service: Service }) {
  const { t, locale } = useI18n();
  const [tip, setTip] = useState<string | null>(null),
    [focused, setFocused] = useState(89);
  const days = Array.from({ length: 90 }, (_, i) => {
    const date = new Date(Date.now() - (89 - i) * 86400000)
      .toISOString()
      .slice(0, 10);
    return { date, value: service.daily?.find((d) => d.date === date) };
  });
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex gap-0.5" aria-label={t("90-day availability")}>
        {days.map(({ date, value }, index) => {
          const state =
            !value ||
            !(
              value.healthy +
              value.failed +
              value.degraded +
              value.planned +
              value.unknown
            )
              ? "empty"
              : value.failed
                ? "outage"
                : value.degraded
                  ? "degraded"
                  : value.unknown
                    ? "unknown"
                    : value.planned
                      ? "maintenance"
                      : "operational";
          return (
            <button
              type="button"
              key={date}
              tabIndex={index === focused ? 0 : -1}
              onKeyDown={(event) => {
                if (
                  !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                    event.key,
                  )
                )
                  return;
                event.preventDefault();
                const step =
                    (event.key === "ArrowRight" ? 1 : -1) *
                    (locale === "ar-SA" ? -1 : 1),
                  next =
                    event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? 89
                        : Math.max(0, Math.min(89, index + step));
                setFocused(next);
                (
                  event.currentTarget.parentElement?.children[
                    next
                  ] as HTMLElement
                )?.focus();
              }}
              className={"uptime-cell " + state}
              aria-label={date + " — " + t(LABELS[state] || "No data")}
              onClick={() => setTip(date)}
              onFocus={() => setTip(date)}
              onBlur={() => setTip(null)}
              onMouseEnter={() => setTip(date)}
              onMouseLeave={() => setTip(null)}
            />
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{t("90 days ago")}</span>
        <span className="tabular-nums">
          {availability(service.daily) === null
            ? t("No measured history")
            : new Intl.NumberFormat(locale, {
                maximumFractionDigits: 2,
              }).format(availability(service.daily)!) +
              "% " +
              t("sample availability")}
        </span>
        <span>{t("Today")}</span>
      </div>
      <p
        className="min-h-4 truncate text-xs text-muted-foreground"
        aria-live="off"
      >
        {tip && (
          <>
            {tip}:{" "}
            {service.daily?.find((d) => d.date === tip)
              ? t("Recorded checks") +
                " " +
                Object.entries(service.daily.find((d) => d.date === tip)!)
                  .filter(([k]) =>
                    [
                      "healthy",
                      "failed",
                      "degraded",
                      "planned",
                      "unknown",
                    ].includes(k),
                  )
                  .map(
                    ([k, v]) =>
                      t(
                        {
                          healthy: "Operational",
                          failed: "Service disruption",
                          planned: "Maintenance",
                          unknown: "Unconfirmed",
                        }[k]!,
                      ) +
                      " " +
                      v,
                  )
                  .join(" / ")
              : t("No measured history")}
          </>
        )}
      </p>
    </div>
  );
}
export function IncidentCard({
  incident,
  services,
  onOpen,
}: {
  incident: Incident;
  services: Service[];
  onOpen: (i: Incident) => void;
}) {
  const { t } = useI18n(),
    date = useDate();
  return (
    <div className="flex flex-col gap-3 border-b py-4 last:border-b-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StateBadge state={incident.phase} />
          <span className="text-xs text-muted-foreground">
            {date(incident.startedAt)}
          </span>
        </div>
        <span className="text-xs text-muted-foreground">
          {t(
            incident.source === "automatic"
              ? "Automatic detection"
              : incident.source === "legacy"
                ? "Legacy archive"
                : "Operator update",
          )}
        </span>
      </div>
      <button
        type="button"
        className="text-start text-sm font-semibold hover:underline"
        onClick={() => onOpen(incident)}
      >
        {incident.title.replace(
          / is (down|unavailable)$/,
          (_, state) => " " + t("is " + state),
        )}
      </button>
      <p className="text-xs text-muted-foreground">
        {incident.serviceIds
          .map((id) => services.find((s) => s.id === id)?.name)
          .filter(Boolean)
          .join(", ") || t("General information")}
      </p>
      <p className="line-clamp-2 text-sm text-muted-foreground">
        {t(incident.updates?.[0]?.message || incident.description)}
      </p>
    </div>
  );
}
function IncidentDetail({
  incident,
  close,
  services,
}: {
  incident: Incident | null;
  close: () => void;
  services: Service[];
}) {
  const { t } = useI18n(),
    date = useDate();
  return (
    <Dialog
      open={!!incident}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {incident?.title.replace(
              / is (down|unavailable)$/,
              (_, state) => " " + t("is " + state),
            )}
          </DialogTitle>
          <DialogDescription>
            {incident?.serviceIds
              .map((id) => services.find((s) => s.id === id)?.name)
              .filter(Boolean)
              .join(", ")}
          </DialogDescription>
        </DialogHeader>
        {incident && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-3">
              <StateBadge state={incident.phase} />
              <span className="text-xs text-muted-foreground">
                {t("Started")} {date(incident.startedAt, true)}
              </span>
            </div>
            <p className="whitespace-pre-wrap text-sm">
              {t(incident.description)}
            </p>
            <Timeline value={0}>
              {(incident.updates?.length
                ? incident.updates
                : [
                    {
                      id: "initial",
                      phase: incident.phase,
                      message: incident.description,
                      at: incident.startedAt,
                    },
                  ]
              ).map((u, i) => (
                <TimelineItem key={u.id} step={i + 1}>
                  <TimelineHeader>
                    <TimelineDate>{date(u.at, true)}</TimelineDate>
                    <TimelineTitle>
                      {t(LABELS[u.phase] || u.phase)}
                    </TimelineTitle>
                  </TimelineHeader>
                  <TimelineIndicator />
                  <TimelineSeparator />
                  <TimelineContent>
                    <p className="whitespace-pre-wrap text-sm">
                      {t(u.message)}
                    </p>
                  </TimelineContent>
                </TimelineItem>
              ))}
            </Timeline>
            {incident.rootCause && (
              <div className="flex flex-col gap-2 border-t pt-4">
                <h3 className="text-sm font-semibold">{t("Root cause")}</h3>
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                  {incident.rootCause}
                </p>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
function MaintenanceList({
  items,
  services,
}: {
  items: Maintenance[];
  services: Service[];
}) {
  const { t } = useI18n(),
    date = useDate();
  return items.length ? (
    <div className="flex flex-col gap-4">
      {items.map((m) => (
        <div
          key={m.id}
          className="flex flex-col gap-2 border-b pb-4 last:border-b-0 last:pb-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{m.title}</h3>
            <StateBadge state={m.phase} />
          </div>
          <p className="text-sm text-muted-foreground">{m.description}</p>
          <p className="text-xs text-muted-foreground">
            {date(m.startsAt, true)} — {date(m.endsAt, true)}
          </p>
          <p className="text-xs text-muted-foreground">
            {m.serviceIds
              .map((id) => services.find((s) => s.id === id)?.name)
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>
      ))}
    </div>
  ) : (
    <Empty message="No maintenance scheduled." />
  );
}
function PublicHistory({
  services,
  onOpen,
}: {
  services: Service[];
  onOpen: (i: Incident) => void;
}) {
  const { t } = useI18n();
  const region = useRef<HTMLDivElement>(null);
  const changePage = (next: number) => {
    setPage(next);
    region.current?.scrollIntoView({ block: "start", behavior: "instant" });
    region.current?.focus({ preventScroll: true });
  };
  const [page, setPage] = useState(0),
    [result, setResult] = useState<{ items: Incident[]; total: number } | null>(
      null,
    ),
    [error, setError] = useState(false),
    [request, setRequest] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError(false);
    setResult(null);
    get<{ items: Incident[]; total: number }>("/incidents?page=" + page)
      .then((v) => {
        if (!cancelled) setResult(v);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [page, request]);
  return (
    <div ref={region} tabIndex={-1} className="scroll-mt-36 outline-none">
      <Panel title="Incident history">
        {error ? (
          <ErrorState retry={() => setRequest(request + 1)} />
        ) : !result ? (
          <Loading />
        ) : (
          <>
            <div className="flex flex-col gap-4">
              {result.items.length ? (
                result.items.map((i) => (
                  <IncidentCard
                    key={i.id}
                    incident={i}
                    services={services}
                    onOpen={onOpen}
                  />
                ))
              ) : (
                <Empty message="No incidents in this period." />
              )}
            </div>
            <div className="mt-5 flex items-center justify-between gap-3 border-t pt-4">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!page}
                onClick={() => changePage(page - 1)}
              >
                {t("Previous")}
              </Button>
              <span className="text-xs tabular-nums text-muted-foreground">
                {page + 1} / {Math.max(1, Math.ceil(result.total / 10))}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={(page + 1) * 10 >= result.total}
                onClick={() => changePage(page + 1)}
              >
                {t("Next")}
              </Button>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
function Detail({
  id,
  services,
  onOpen,
}: {
  id: string;
  services: Service[];
  onOpen: (i: Incident) => void;
}) {
  const { t } = useI18n(),
    date = useDate();
  const [data, setData] = useState<{
      service: Service;
      checks: { at: string; ms: number | null; result: string }[];
      incidents: Incident[];
      maintenance: Maintenance[];
    } | null>(null),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    setData(null);
    const load = () => {
      if (document.visibilityState !== "visible") return;
      get<any>("/service/" + encodeURIComponent(id))
        .then((v) => {
          if (live) {
            setData(v);
            setError(false);
          }
        })
        .catch(() => {
          if (live) setError(true);
        });
    };
    load();
    const timer = setInterval(load, 60000);
    document.addEventListener("visibilitychange", load);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [id, retry]);
  if (error) return <ErrorState retry={() => setRetry(retry + 1)} />;
  if (!data) return <Loading />;
  const buckets = latencyBuckets(data.checks, Date.now());
  const max = Math.max(...buckets.map((v) => v.ms ?? 0), 1);
  return (
    <div className="flex flex-col gap-6">
      <a
        className="flex items-center gap-2 text-sm text-muted-foreground"
        href="#services"
      >
        <ArrowLeft className="size-4" />
        {t("All services")}
      </a>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {data.service.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {data.service.description || t(data.service.group)}
          </p>
        </div>
        <StateBadge state={current(data.service)} />
      </div>
      <Panel title="Availability" description="Measured checks, shown in UTC.">
        <Uptime service={data.service} />
      </Panel>
      <Panel
        title="Response time"
        description="HTTP response headers measured by GitHub Actions."
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              downloadCsv(
                data.service.slug + "-checks",
                ["UTC", t("Response time") + " (ms)", t("Status")],
                data.checks.map((c) => [
                  c.at,
                  c.ms,
                  t(LABELS[c.result] || c.result),
                ]),
              )
            }
          >
            <Download />
            {t("Export")}
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <div
            className="flex h-40 items-end gap-0.5 overflow-hidden"
            role="img"
            aria-label={t("24-hour response time")}
          >
            {data.checks.length ? (
              buckets.map((c, i) => (
                <div
                  key={c.at + i}
                  title={
                    new Intl.DateTimeFormat(undefined, {
                      dateStyle: "short",
                      timeStyle: "short",
                      timeZone: "UTC",
                    }).format(new Date(c.at)) +
                    " UTC" +
                    " / " +
                    (c.ms === null ? t("Unconfirmed") : c.ms + " ms")
                  }
                  className={
                    "min-w-0 flex-1 " +
                    (c.ms === null ? "bg-muted" : "bg-primary/70")
                  }
                  style={{
                    height:
                      c.ms === null
                        ? "8%"
                        : Math.max(4, (c.ms / max) * 100) + "%",
                  }}
                />
              ))
            ) : (
              <Empty message="No measured history" />
            )}
          </div>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{t("24 hours")}</span>
            <span>{t("Now")}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("30-minute averages · UTC")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(
              "Gaps are not interpolated. Planned maintenance is excluded from sample availability.",
            )}
          </p>
        </div>
      </Panel>
      <Panel title="Service incidents">
        {data.incidents.length ? (
          data.incidents.map((i) => (
            <IncidentCard
              key={i.id}
              incident={i}
              services={services}
              onOpen={onOpen}
            />
          ))
        ) : (
          <Empty message="No incidents in this period." />
        )}
      </Panel>
      <Panel title="Maintenance">
        <MaintenanceList items={data.maintenance} services={services} />
      </Panel>
    </div>
  );
}
export function PublicApp() {
  const { t, locale } = useI18n(),
    date = useDate();
  const [data, setData] = useState<Snapshot | null>(null),
    [error, setError] = useState(false),
    [loading, setLoading] = useState(false),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState<Incident | null>(null),
    [hash, setHash] = useState(location.hash.slice(1) || "overview");
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await get<Snapshot>("/public");
      if (!Array.isArray(next.services)) throw Error("Invalid data");
      setData(next);
      setError(false);
      try {
        sessionStorage.setItem("rifzki-status-snapshot", JSON.stringify(next));
      } catch {}
    } catch {
      setError(true);
      setData((previous) => {
        if (previous) return previous;
        try {
          return JSON.parse(
            sessionStorage.getItem("rifzki-status-snapshot") || "null",
          );
        } catch {
          return null;
        }
      });
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 60000);
    const focus = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", focus);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [load]);
  useEffect(() => {
    const change = () => {
      setHash(location.hash.slice(1) || "overview");
      window.scrollTo({ top: 0, behavior: "instant" });
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const view = hash.startsWith("service/")
    ? "services"
    : ["overview", "services", "incidents", "maintenance"].includes(hash)
      ? hash
      : "overview";
  const services = data?.services || [],
    visible = services.filter((s) =>
      (s.name + " " + s.group + " " + s.description)
        .toLowerCase()
        .includes(query.toLowerCase()),
    );
  const groups = useMemo(
    () => [...new Set(visible.map((s) => s.group))],
    [visible.map((s) => s.group).join("|")],
  );
  const enabled = services.filter((s) => s.enabled),
    unknown = enabled.some((s) => current(s) === "unknown"),
    outage = enabled.some((s) => current(s) === "outage"),
    degraded = enabled.some((s) => current(s) === "degraded"),
    maintaining = enabled.some((s) => current(s) === "maintenance");
  const delayed = data ? collectionDelayed(data, Date.now()) : false;
  const overall = !enabled.length
    ? "empty"
    : outage
      ? "outage"
      : unknown
        ? "unknown"
        : degraded
          ? "degraded"
          : maintaining
            ? "maintenance"
            : "operational";
  const titles: Record<string, string> = {
    empty: "No public services listed",
    operational: "All services operational",
    outage: "Some services are disrupted",
    degraded: "Some services are degraded",
    unknown: "Some service status is unconfirmed",
    maintenance: "Scheduled maintenance in progress",
  };
  const planned = (data?.maintenance || []).filter((m) =>
    ["scheduled", "in_progress"].includes(m.phase),
  );
  return (
    <Shell>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("Service status")}
          </h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>
            {t("Last checked")} {date(data?.monitor.lastRun?.completed_at)}
          </span>
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            disabled={loading}
            aria-label={t("Refresh status")}
            onClick={load}
          >
            <RefreshCw />
          </Button>
        </div>
      </div>
      <Tabs
        value={view}
        onValueChange={(value) => {
          location.hash = String(value);
        }}
        className="bg-background lg:sticky lg:top-[var(--trust-header-height)] lg:z-30"
      >
        <div className="min-w-0 overflow-x-auto py-2">
          <TabsList variant="line">
            <TabsTrigger value="overview">{t("Status")}</TabsTrigger>
            <TabsTrigger value="services">{t("Services")}</TabsTrigger>
            <TabsTrigger value="incidents">{t("Incidents")}</TabsTrigger>
            <TabsTrigger value="maintenance">{t("Maintenance")}</TabsTrigger>
          </TabsList>
        </div>
      </Tabs>
      {error && !data && (
        <ErrorState
          retry={load}
          message="Fresh status could not be loaded. Previously verified data may be shown."
        />
      )}
      {data && (
        <Alert
          variant={
            error || delayed || overall === "unknown" || overall === "degraded"
              ? "warning"
              : overall === "outage"
                ? "destructive"
                : overall === "operational"
                  ? "success"
                  : "info"
          }
          role="status"
        >
          {error || delayed ? (
            <Clock3 />
          ) : overall === "operational" ? (
            <CheckCircle2 />
          ) : (
            <TriangleAlert />
          )}
          <AlertTitle>
            {t(
              error
                ? "Live updates could not be loaded"
                : delayed
                  ? "Live status temporarily unavailable"
                  : titles[overall],
            )}
          </AlertTitle>
          <AlertDescription>
            {error || delayed ? (
              <>
                <p>
                  {t(
                    "Current availability cannot be confirmed. Last recorded checks remain available below.",
                  )}
                </p>
                <p>
                  {t("Last successful check")}:{" "}
                  {date(data.monitor.lastRun?.completed_at, true)}
                  {data.monitor.lastRun?.completed_at &&
                    " · " +
                      new Intl.RelativeTimeFormat(locale, {
                        numeric: "auto",
                      }).format(
                        Math.round(
                          (Date.parse(data.monitor.lastRun.completed_at) -
                            Date.now()) /
                            60000,
                        ),
                        "minute",
                      )}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  disabled={loading}
                  onClick={load}
                >
                  <RefreshCw />
                  {t("Refresh status")}
                </Button>
              </>
            ) : enabled.length ? (
              <>
                {enabled.filter((s) => current(s) === "operational").length} /{" "}
                {enabled.length} {t("services verified operational")}
              </>
            ) : null}
          </AlertDescription>
        </Alert>
      )}
      {!data ? (
        !error && <Loading />
      ) : hash.startsWith("service/") ? (
        <Detail id={hash.slice(8)} services={services} onOpen={setSelected} />
      ) : (
        <>
          {view === "overview" && (
            <>
              <div className="grid min-w-0 grid-cols-2 gap-4 xl:grid-cols-4">
                {[
                  {
                    label: "Monitored services",
                    value: enabled.length,
                    icon: Server,
                  },
                  {
                    label: "Active incidents",
                    value: data.incidents.length,
                    icon: TriangleAlert,
                  },
                  {
                    label: "Upcoming maintenance",
                    value: planned.length,
                    icon: Wrench,
                  },
                  {
                    label: "Check interval",
                    value: "5 " + t("minutes"),
                    icon: Activity,
                  },
                ].map((k) => (
                  <Frame key={k.label} spacing="default">
                    <FramePanel>
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>{t(k.label)}</span>
                          <k.icon className="size-4" />
                        </div>
                        <span className="text-2xl font-semibold tracking-tight tabular-nums">
                          {k.value}
                        </span>
                      </div>
                    </FramePanel>
                  </Frame>
                ))}
              </div>
              {data.incidents.length > 0 && (
                <Panel title="Active incidents">
                  {data.incidents.map((i) => (
                    <IncidentCard
                      key={i.id}
                      incident={i}
                      services={services}
                      onOpen={setSelected}
                    />
                  ))}
                </Panel>
              )}
            </>
          )}
          {(view === "overview" || view === "services") && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold tracking-tight">
                  {t("Service directory")}
                </h2>
                <div className="relative w-full sm:w-72">
                  <Input
                    placeholder={t("Search services")}
                    aria-label={t("Search services")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              </div>
              {!visible.length ? (
                <Panel title="Services">
                  <Empty
                    message={
                      query
                        ? "No services match your search."
                        : "No public services listed"
                    }
                    action={
                      query ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setQuery("")}
                        >
                          {t("Clear search")}
                        </Button>
                      ) : undefined
                    }
                  />
                </Panel>
              ) : (
                groups.map((group) => (
                  <Frame key={group} spacing="default" stacked>
                    <FrameHeader>
                      <FrameTitle>{t(group)}</FrameTitle>
                    </FrameHeader>
                    {visible
                      .filter((s) => s.group === group)
                      .map((service) => (
                        <FramePanel key={service.id}>
                          <div className="flex min-w-0 flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <a
                                className="flex min-w-0 items-center gap-2 text-sm font-semibold hover:underline"
                                href={"#service/" + service.id}
                              >
                                <span className="break-all">
                                  {service.name}
                                </span>
                                <ArrowUpRight className="size-3 shrink-0" />
                              </a>
                              <StateBadge state={current(service)} />
                            </div>
                            <Uptime service={service} />
                            <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                              <span>
                                {usable(service) && service.responseMs !== null
                                  ? service.responseMs + " ms"
                                  : service.responseMs !== null
                                    ? t("Last measured") +
                                      ": " +
                                      service.responseMs +
                                      " ms"
                                    : t("No fresh response measurement")}
                              </span>
                              <span>
                                {t("Last checked")} {date(service.checkedAt)}
                              </span>
                            </div>
                          </div>
                        </FramePanel>
                      ))}
                  </Frame>
                ))
              )}
              <p className="text-xs text-muted-foreground">
                {t(
                  "Availability is based on measured samples. Unknown periods are not assumed healthy.",
                )}
              </p>
            </>
          )}
          {view === "overview" && (
            <>
              <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
                <Panel title="Scheduled maintenance">
                  <MaintenanceList items={planned} services={services} />
                </Panel>
                <Panel title="Monitoring health">
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm">
                        {t("Monitoring pipeline")}
                      </span>
                      <StateBadge state={data.monitor.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t("Last successful collection")}{" "}
                      {date(data.monitor.lastRun?.completed_at, true)}
                    </p>
                  </div>
                </Panel>
              </div>
              <NetworkContext />
            </>
          )}
          {view === "incidents" && (
            <PublicHistory services={services} onOpen={setSelected} />
          )}{" "}
          {view === "maintenance" && (
            <Panel title="Maintenance">
              <MaintenanceList items={data.maintenance} services={services} />
            </Panel>
          )}
        </>
      )}
      <IncidentDetail
        incident={selected}
        services={services}
        close={() => setSelected(null)}
      />
    </Shell>
  );
}
