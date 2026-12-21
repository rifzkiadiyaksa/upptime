// Regional evidence expires against wall-clock time independently of service health.
import { useEffect, useRef, useState } from "react";
import { Flag } from "./flag";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/reui/badge";
import { Panel } from "./shared";
import { useI18n, useDate } from "./i18n";
import { createIntelligenceClient } from "./lib/intelligence-client.mjs";
const PROXY =
  "https://rifzki-status-intelligence.re-open.workers.dev/api/network-intelligence";
export function NetworkContext({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n(),
    date = useDate();
  const element = useRef<HTMLDivElement>(null),
    selected = useRef("ID"),
    [region, setRegion] = useState("ID"),
    [snapshots, setSnapshots] = useState<any[]>([]),
    [loading, setLoading] = useState(false);
  const client = useRef<any>(null);
  if (!client.current)
    client.current = createIntelligenceClient({
      active: () => {
        const r = element.current?.getBoundingClientRect();
        return (
          document.visibilityState === "visible" &&
          !!r &&
          r.bottom > 0 &&
          r.top < innerHeight
        );
      },
      onChange: () => {
        setSnapshots(client.current.values());
        setLoading(false);
      },
    });
  useEffect(() => {
    const refresh = () => {
      if (!element.current) return;
      selected.current = region;
      client.current.refresh(PROXY, region);
    };
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setLoading(
          !client.current.values().some((v: any) => v.region === region),
        );
        refresh();
      }
    });
    if (element.current) observer.observe(element.current);
    const timer = setInterval(refresh, 120000);
    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => {
      observer.disconnect();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [region]);
  const original = snapshots.find((s) => s.region === region),
    fresh =
      original?.checkedAt &&
      Date.now() - Date.parse(original.checkedAt) < 900000,
    state = fresh ? original : null;
  const n = (v: any, suffix = "") =>
    typeof v === "number" ? v.toFixed(1) + suffix : "—";
  return (
    <div ref={element}>
      <Panel
        title="Regional context"
        compact={compact}
        action={
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={region === "ID" ? "secondary" : "ghost"}
              onClick={() => setRegion("ID")}
            >
              <Flag country="id" /> ID
            </Button>
            <Button
              type="button"
              size="sm"
              variant={region === "SG" ? "secondary" : "ghost"}
              onClick={() => setRegion("SG")}
            >
              <Flag country="sg" /> SG
            </Button>
          </div>
        }
      >
        <div className={"flex flex-col " + (compact ? "gap-2" : "gap-4")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant={state ? "success-light" : "primary-light"}>
              {t(
                state
                  ? state.delivery === "previous"
                    ? "Using last verified regional data"
                    : state.status === "partial"
                      ? "Partial regional data"
                      : "Regional data available"
                  : loading
                    ? "Loading regional data"
                    : "Telemetry unavailable",
              )}
            </Badge>
            <span
              className={compact ? "sr-only" : "text-xs text-muted-foreground"}
            >
              {state
                ? t("Retrieved") + " " + date(state.checkedAt)
                : t("Awaiting a verified regional snapshot")}
            </span>
          </div>
          {loading && !state ? (
            <Skeleton className="h-20 w-full" />
          ) : (
            <div
              className={
                compact
                  ? "grid grid-cols-4 gap-2"
                  : "grid grid-cols-2 gap-4 lg:grid-cols-4"
              }
            >
              {[
                {
                  label: compact ? "Idle RTT" : "Regional idle RTT",
                  value: n(state?.latency?.idleMs, " ms"),
                },
                {
                  label: compact ? "IQI median" : "Regional IQI median",
                  value: n(state?.latency?.iqiP50Ms, " ms"),
                },
                { label: "HTTP/3", value: n(state?.adoption?.http3, "%") },
                { label: "IPv6", value: n(state?.adoption?.ipv6, "%") },
              ].map((m) => (
                <div key={m.label} className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">
                    {t(m.label)}
                  </span>
                  <strong
                    className={
                      (compact ? "text-sm" : "text-lg") +
                      " font-semibold tabular-nums"
                    }
                  >
                    {m.value}
                  </strong>
                </div>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {t(
              compact
                ? "Regional measurements do not establish service health."
                : "Regional measurements do not prove the health of an individual service. Data is requested only while this section is visible.",
            )}
          </p>
        </div>
      </Panel>
    </div>
  );
}
