import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Moon, Sun, ArrowUpRight, ShieldCheck, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  Frame,
  FramePanel,
  FrameHeader,
  FrameTitle,
  FrameDescription,
} from "@/components/reui/frame";
import { Badge } from "@/components/reui/badge";
import { Alert, AlertTitle, AlertDescription } from "@/components/reui/alert";
import {
  Empty as EmptyRoot,
  EmptyHeader,
  EmptyDescription,
  EmptyMedia,
  EmptyContent,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Flag } from "./flag";
import { useI18n, LANGUAGES } from "./i18n";
export const LABELS: Record<string, string> = {
  operational: "Operational",
  degraded: "Degraded",
  outage: "Service disruption",
  unknown: "Unconfirmed",
  maintenance: "Maintenance",
  paused: "Monitoring paused",
  investigating: "Investigating",
  identified: "Identified",
  monitoring: "Monitoring",
  resolved: "Resolved",
  scheduled: "Scheduled",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
  healthy: "Healthy",
  delayed: "Delayed",
  minor: "Minor",
  major: "Major",
  critical: "Critical",
  informational: "Informational",
};
export function StateBadge({ state }: { state: string }) {
  const { t } = useI18n();
  const variant =
    state === "operational" ||
    state === "resolved" ||
    state === "healthy" ||
    state === "completed"
      ? "success-light"
      : state === "outage" || state === "critical"
        ? "destructive-light"
        : state === "degraded" ||
            state === "investigating" ||
            state === "major" ||
            state === "delayed"
          ? "warning-light"
          : state === "unknown" || state === "paused" || state === "cancelled"
            ? "primary-light"
            : "info-light";
  return <Badge variant={variant}>{t(LABELS[state] || state)}</Badge>;
}
export function Shell({
  children,
  admin = false,
}: {
  children: ReactNode;
  admin?: boolean;
}) {
  const { locale, setLocale, t } = useI18n();
  const header = useRef<HTMLElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  useEffect(() => {
    if (!header.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setHeaderHeight(entry.target.getBoundingClientRect().height),
    );
    observer.observe(header.current);
    return () => observer.disconnect();
  }, []);
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem("rifzki-theme") === "dark";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem("rifzki-theme", dark ? "dark" : "light");
    } catch {}
  }, [dark]);
  return (
    <div
      className="min-h-svh bg-background text-foreground"
      style={{ "--trust-header-height": headerHeight + "px" } as CSSProperties}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        {t("Skip to dashboard")}
      </a>
      <header
        ref={header}
        className="border-b bg-background lg:sticky lg:top-0 lg:z-40"
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <a
            href={admin ? "https://status.rifzki.my.id/" : "#overview"}
            className="flex items-center gap-3"
            aria-label="Trust"
          >
            <img
              src={admin ? "/status-console/logo.svg" : "./logo.svg"}
              width="36"
              height="36"
              alt=""
            />
            <div className="flex flex-col gap-0.5">
              <span className="text-lg font-semibold tracking-tight">
                Trust
              </span>
            </div>
          </a>
          <div className="flex items-center gap-2">
            <Select
              value={locale}
              onValueChange={(value) => setLocale(String(value))}
              items={LANGUAGES}
            >
              <SelectTrigger size="sm" aria-label={t("Change language")}>
                <SelectValue>
                  <span className="inline-flex items-center gap-2">
                    <Flag
                      country={
                        LANGUAGES.find((l) => l.value === locale)!.country
                      }
                    />
                    <span>
                      {LANGUAGES.find((l) => l.value === locale)!.label}
                    </span>
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.value} value={l.value}>
                    <span className="inline-flex items-center gap-2">
                      <Flag country={l.country} />
                      <span>{l.label}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={t("Toggle theme")}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            {admin && (
              <a
                href="https://status.rifzki.my.id/"
                className="hidden text-xs text-muted-foreground hover:text-foreground sm:flex sm:items-center sm:gap-1"
              >
                {t("Public status")}
                <ArrowUpRight className="size-3" />
              </a>
            )}
          </div>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex min-w-0 max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8"
      >
        {children}
      </main>
      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 border-t px-4 py-6 text-xs text-muted-foreground sm:px-6">
        <span>
          {t("Runs on the infrastructure of")}{" "}
          <a
            className="font-medium text-foreground"
            href="https://rifzki.my.id"
          >
            Rifzki Adiyaksa
          </a>
        </span>
        {admin && (
          <a href="https://status.rifzki.my.id/">{t("Public status")}</a>
        )}
      </footer>
    </div>
  );
}
export function Panel({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Frame spacing="default">
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <FrameTitle>{t(title)}</FrameTitle>
          {description && <FrameDescription>{t(description)}</FrameDescription>}
        </div>
        {action}
      </FrameHeader>
      <FramePanel>{children}</FramePanel>
    </Frame>
  );
}
export function Loading() {
  const { t } = useI18n();
  return (
    <div
      className="flex flex-col gap-4"
      role="status"
      aria-label={t("Loading")}
    >
      <Skeleton className="h-8 w-52" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
export function ErrorState({
  retry,
  message = "Status data could not be loaded.",
}: {
  retry: () => void;
  message?: string;
}) {
  const { t } = useI18n();
  return (
    <Alert variant="warning">
      <AlertTitle>{t("Updates unavailable")}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <span>{t(message)}</span>
        <Button type="button" variant="outline" size="sm" onClick={retry}>
          <RefreshCw />
          {t("Retry")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
export function Empty({
  message,
  action,
}: {
  message: string;
  action?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <EmptyRoot>
      <EmptyHeader>
        <EmptyMedia>
          <ShieldCheck className="size-6 text-muted-foreground" />
        </EmptyMedia>
        <EmptyDescription>{t(message)}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </EmptyRoot>
  );
}
