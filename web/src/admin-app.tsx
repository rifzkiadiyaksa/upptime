import { LocalizedDialogContent as DialogContent } from "./localized-dialog";
import { ServiceManager } from "./service-manager";
// The clock is used for measured-data expiry and the new-maintenance default window, never generated demo data.
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  Plus,
  RefreshCw,
  ArrowUpRight,
  Download,
  LogIn,
  ShieldCheck,
  Pencil,
} from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import type { DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Alert, AlertTitle, AlertDescription } from "@/components/reui/alert";
import { toast } from "sonner";
import {
  Shell,
  Panel,
  StateBadge,
  Loading,
  ErrorState,
  Empty,
  LABELS,
} from "./shared";
import { Grid } from "./grid";
import { contentDraft } from "./lib/content.mjs";
import { useI18n, useDate, translateTo } from "./i18n";
import { SSO, downloadCsv } from "./lib/api";
import type { Service, Incident, Maintenance, Pipeline } from "./types";
type Session = { user: { name: string; email: string }; csrf: string };
type Resource = "services" | "incidents" | "maintenance" | "pipeline" | "audit";
type RecordData = Record<string, any>;
const localDate = (value?: string) => {
  const d = value ? new Date(value) : new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
function FormField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const { t, content } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      <Label>{t(label)}</Label>
      {children}
    </div>
  );
}
function Choice({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  label: string;
}) {
  const { t, content } = useI18n();
  return (
    <Select
      value={value}
      onValueChange={(v) => onChange(String(v))}
      items={options.map((v) => ({ value: v, label: t(LABELS[v] || v) }))}
    >
      <SelectTrigger aria-label={t(label)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((v) => (
          <SelectItem key={v} value={v}>
            {t(LABELS[v] || v)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
function BilingualField({
  label,
  field,
  draft,
  change,
  required = false,
  maxLength = 4000,
  multiline = false,
}: {
  label: string;
  field: string;
  draft: RecordData;
  change: (locale: string, field: string, value: string) => void;
  required?: boolean;
  maxLength?: number;
  multiline?: boolean;
}) {
  const { t, content } = useI18n();
  const needsBoth =
    required ||
    ["en-US", "id-ID"].some((locale) =>
      draft.translations[locale][field]?.trim(),
    );
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-2 text-sm font-medium">{t(label)}</legend>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(
          [
            ["en-US", "English (US)"],
            ["id-ID", "Bahasa Indonesia"],
          ] as const
        ).map(([locale, language]) => {
          const Control = multiline ? Textarea : Input;
          return (
            <div key={locale} className="flex min-w-0 flex-col gap-2">
              <Label htmlFor={field + "-" + locale}>{language}</Label>
              <Control
                id={field + "-" + locale}
                lang={locale}
                aria-label={t(label) + " · " + language}
                required={needsBoth}
                maxLength={maxLength}
                value={draft.translations[locale][field] || ""}
                onChange={(e) => change(locale, field, e.target.value)}
              />
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
export function Editor({
  resource,
  record,
  services,
  close,
  save,
}: {
  resource: Resource;
  record: RecordData;
  services: Service[];
  close: () => void;
  save: (value: RecordData) => Promise<void>;
}) {
  const { t, content } = useI18n(),
    [draft, setDraft] = useState<RecordData>(() => ({
      ...record,
      translations: contentDraft(record, resource, (value: string) =>
        translateTo(value, "id-ID"),
      ),
      name: record.name || "",
      url: record.url || "",
      slug: record.slug || "",
      group: record.group || "Services",
      description: record.description || "",
      title: record.title || "",
      enabled: record.enabled !== false,
      isPublic: record.isPublic !== false,
      expectedMin: record.expectedMin ?? 200,
      expectedMax: record.expectedMax ?? 399,
      timeoutMs: record.timeoutMs ?? 10000,
      failureThreshold: record.failureThreshold ?? 2,
      phase: record.phase || "investigating",
      impact: record.impact || "minor",
      serviceIds: record.serviceIds || [],
      startsAt: localDate(record.startsAt),
      endsAt: localDate(
        record.endsAt || new Date(Date.now() + 3600000).toISOString(),
      ),
      rootCause: record.rootCause || "",
      message: "",
    })),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const set = (key: string, value: any) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const changeContent = (locale: string, field: string, value: string) =>
    setDraft((d) => ({
      ...d,
      translations: {
        ...d.translations,
        [locale]: { ...d.translations[locale], [field]: value },
      },
    }));
  const translatedField = (
    label: string,
    field: string,
    maxLength: number,
    required = false,
    multiline = false,
  ) => (
    <BilingualField
      label={label}
      field={field}
      draft={draft}
      change={changeContent}
      maxLength={maxLength}
      required={required}
      multiline={multiline}
    />
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const value = { ...draft, ...draft.translations["en-US"] };
      if (resource === "maintenance") {
        value.startsAt = new Date(draft.startsAt).toISOString();
        value.endsAt = new Date(draft.endsAt).toISOString();
      }
      await save(value);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) close();
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {t(record.id ? "Edit record" : "Create record")}
          </DialogTitle>
          <DialogDescription>
            {t(
              resource === "services"
                ? "Changes apply on the next monitoring cycle."
                : resource === "incidents"
                  ? "Publish an update with affected services."
                  : "Schedule a maintenance window for affected services.",
            )}
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-5" onSubmit={submit}>
          {error && (
            <Alert variant="destructive">
              <AlertTitle>{t("Could not save")}</AlertTitle>
              <AlertDescription>{t(error)}</AlertDescription>
            </Alert>
          )}
          {record.id &&
            !record.translations?.["en-US"] &&
            (record.title || record.description) && (
              <details className="rounded-lg border p-3 text-sm">
                <summary>{t("Original content awaiting translation")}</summary>
                <p className="mt-2 whitespace-pre-wrap">{record.title}</p>
                <p className="mt-2 whitespace-pre-wrap">{record.description}</p>
                {record.rootCause && (
                  <p className="mt-2 whitespace-pre-wrap">{record.rootCause}</p>
                )}
              </details>
            )}
          {resource === "services" ? (
            <>
              {translatedField("Service name", "name", 120, true)}
              {translatedField("Group", "group", 80, true)}
              <FormField label="HTTPS URL">
                <Input
                  aria-label={t("HTTPS URL")}
                  type="url"
                  required
                  placeholder="https://example.com"
                  value={draft.url}
                  onChange={(e) => set("url", e.target.value)}
                />
              </FormField>
              <FormField label="Identifier">
                <Input
                  aria-label={t("Identifier")}
                  placeholder={t("Generated from hostname if empty")}
                  value={draft.slug}
                  onChange={(e) => set("slug", e.target.value)}
                />
              </FormField>
              {translatedField("Description", "description", 500, false, true)}
              <div className="grid grid-cols-2 gap-4">
                <FormField label="Expected HTTP minimum">
                  <Input
                    aria-label={t("Expected HTTP minimum")}
                    type="number"
                    min={100}
                    max={599}
                    required
                    value={draft.expectedMin}
                    onChange={(e) => set("expectedMin", Number(e.target.value))}
                  />
                </FormField>
                <FormField label="Expected HTTP maximum">
                  <Input
                    aria-label={t("Expected HTTP maximum")}
                    type="number"
                    min={100}
                    max={599}
                    required
                    value={draft.expectedMax}
                    onChange={(e) => set("expectedMax", Number(e.target.value))}
                  />
                </FormField>
                <FormField label="Timeout (ms)">
                  <Input
                    aria-label={t("Timeout (ms)")}
                    type="number"
                    min={2000}
                    max={20000}
                    required
                    value={draft.timeoutMs}
                    onChange={(e) => set("timeoutMs", Number(e.target.value))}
                  />
                </FormField>
                <FormField label="Consecutive failures">
                  <Input
                    aria-label={t("Consecutive failures")}
                    type="number"
                    min={1}
                    max={5}
                    required
                    value={draft.failureThreshold}
                    onChange={(e) =>
                      set("failureThreshold", Number(e.target.value))
                    }
                  />
                </FormField>
              </div>
              <div className="flex flex-wrap gap-5">
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={draft.enabled}
                    onCheckedChange={(v) => set("enabled", v)}
                  />
                  {t("Monitoring enabled")}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={draft.isPublic}
                    onCheckedChange={(v) => set("isPublic", v)}
                  />
                  {t("Show on public page")}
                </label>
              </div>
              <p className="text-xs text-muted-foreground">
                {t(
                  "Pause or hide a service to archive it. Historical records are retained.",
                )}
              </p>
            </>
          ) : (
            <>
              {translatedField("Title", "title", 180, true)}
              {translatedField("Description", "description", 4000, false, true)}
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-3 text-sm font-medium">
                  {t("Affected services")}
                </legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {services.map((s) => (
                    <label
                      key={s.id}
                      className="flex min-w-0 items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={draft.serviceIds.includes(s.id)}
                        onCheckedChange={(v) =>
                          set(
                            "serviceIds",
                            v
                              ? [...draft.serviceIds, s.id]
                              : draft.serviceIds.filter(
                                  (id: string) => id !== s.id,
                                ),
                          )
                        }
                      />
                      <span className="break-all">{content(s, "name")}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {resource === "incidents" ? (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField label="Phase">
                      <Choice
                        label="Phase"
                        value={draft.phase}
                        options={[
                          "investigating",
                          "identified",
                          "monitoring",
                          "resolved",
                        ]}
                        onChange={(v) => set("phase", v)}
                      />
                    </FormField>
                    <FormField label="Impact">
                      <Choice
                        label="Impact"
                        value={draft.impact}
                        options={[
                          "informational",
                          "minor",
                          "major",
                          "critical",
                        ]}
                        onChange={(v) => set("impact", v)}
                      />
                    </FormField>
                  </div>
                  {translatedField(
                    "Public update",
                    "message",
                    4000,
                    false,
                    true,
                  )}
                  {translatedField(
                    "Root cause",
                    "rootCause",
                    8000,
                    false,
                    true,
                  )}
                </>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    {t("Time zone")}:{" "}
                    {Intl.DateTimeFormat().resolvedOptions().timeZone}
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField label="Starts">
                      <Input
                        aria-label={t("Starts")}
                        type="datetime-local"
                        required
                        value={draft.startsAt}
                        onChange={(e) => set("startsAt", e.target.value)}
                      />
                    </FormField>
                    <FormField label="Ends">
                      <Input
                        aria-label={t("Ends")}
                        type="datetime-local"
                        required
                        value={draft.endsAt}
                        onChange={(e) => set("endsAt", e.target.value)}
                      />
                    </FormField>
                  </div>
                  {record.id && (
                    <label className="flex items-center gap-2 text-sm">
                      <Switch
                        checked={!!draft.cancelled}
                        onCheckedChange={(v) => set("cancelled", v)}
                      />
                      {t("Cancel maintenance")}
                    </label>
                  )}
                </>
              )}
            </>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={close}
            >
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {t(saving ? "Saving…" : "Save changes")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export function AdminApp() {
  const { t, content } = useI18n(),
    date = useDate();
  const [session, setSession] = useState<Session | null>(null),
    [verifying, setVerifying] = useState(true),
    [available, setAvailable] = useState(true),
    [resource, setResource] = useState<Resource>("services"),
    [data, setData] = useState<RecordData | null>(null),
    [services, setServices] = useState<Service[]>([]),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(false),
    [editor, setEditor] = useState<RecordData | null>(null),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(0);
  const call = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const r = await fetch("/api/status" + path, {
        ...options,
        cache: "no-store",
        credentials: "same-origin",
        signal: AbortSignal.timeout(15000),
        headers: {
          "Content-Type": "application/json",
          ...(session ? { "x-csrf-token": session.csrf } : {}),
          ...options.headers,
        },
      });
      if (r.status === 401 || r.status === 403) {
        setSession(null);
        setData(null);
        throw Error("Your session has ended. Sign in again.");
      }
      const value = await r.json();
      if (!r.ok) throw Error(value.error || "Request failed.");
      return value;
    },
    [session],
  );
  useEffect(() => {
    let live = true;
    const verify = async () => {
      try {
        const r = await fetch("/api/status/session", {
          cache: "no-store",
          credentials: "same-origin",
          signal: AbortSignal.timeout(8000),
        });
        if (r.status === 401 || r.status === 403) {
          if (live) {
            setSession(null);
            setData(null);
          }
          return;
        }
        if (!r.ok) throw Error("Unavailable");
        const value = await r.json();
        if (live) {
          setSession(value);
          setAvailable(true);
        }
      } catch {
        if (live) setAvailable(false);
      } finally {
        if (live) setVerifying(false);
      }
    };
    verify();
    const focus = () => {
      if (document.visibilityState === "visible") verify();
    };
    const interval = setInterval(focus, 60000);
    document.addEventListener("visibilitychange", focus);
    window.addEventListener("focus", focus);
    return () => {
      live = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", focus);
      window.removeEventListener("focus", focus);
    };
  }, []);
  const refresh = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError(false);
    try {
      const next = await call(
        "/admin/" +
          resource +
          (resource === "incidents" ? "?page=" + page : ""),
      );
      const registry =
        resource === "services" ? next : await call("/admin/services");
      setData(next);
      setServices(registry.items.filter((s: Service) => !s.deletedAt));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [session, call, resource, page]);
  useEffect(() => {
    refresh();
  }, [refresh]);
  const save = async (value: RecordData) => {
    if (!available)
      throw Error("Session verification is unavailable. Retry before saving.");
    await call("/admin/" + resource + (value.id ? "/" + value.id : ""), {
      method: value.id ? "PATCH" : "POST",
      body: JSON.stringify(value),
    });
    toast.success(t("Changes saved"));
    await refresh();
  };
  const columns = useMemo<ColumnDef<DataGridFeatures, any>[]>(() => {
    const edit = {
      id: "actions",
      header: t("Actions"),
      cell: ({ row }: any) => (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setEditor(row.original)}
        >
          <Pencil />
          {t("Edit")}
        </Button>
      ),
      size: 90,
    };
    if (resource === "services") return [];
    if (resource === "incidents")
      return [
        {
          accessorKey: "title",
          header: t("Incident"),
          size: 320,
          cell: ({ row }: any) => content(row.original, "title"),
        },
        {
          id: "phase",
          header: t("Phase"),
          cell: ({ row }: any) => <StateBadge state={row.original.phase} />,
          size: 150,
        },
        {
          accessorKey: "source",
          header: t("Source"),
          cell: ({ row }: any) =>
            t(
              { automatic: "Automatic", manual: "Manual", legacy: "Legacy" }[
                row.original.source as string
              ] || row.original.source,
            ),
          size: 120,
        },
        {
          id: "started",
          header: t("Started"),
          cell: ({ row }: any) => date(row.original.startedAt),
          size: 180,
        },
        edit,
      ];
    if (resource === "maintenance")
      return [
        {
          accessorKey: "title",
          header: t("Maintenance"),
          size: 300,
          cell: ({ row }: any) => content(row.original, "title"),
        },
        {
          id: "phase",
          header: t("Status"),
          cell: ({ row }: any) => <StateBadge state={row.original.phase} />,
          size: 150,
        },
        {
          id: "start",
          header: t("Starts"),
          cell: ({ row }: any) => date(row.original.startsAt),
          size: 180,
        },
        {
          id: "end",
          header: t("Ends"),
          cell: ({ row }: any) => date(row.original.endsAt),
          size: 180,
        },
        edit,
      ];
    if (resource === "audit")
      return [
        { accessorKey: "action", header: t("Action"), size: 140 },
        { accessorKey: "entity", header: t("Resource"), size: 130 },
        { accessorKey: "actor", header: t("Actor"), size: 240 },
        {
          id: "time",
          header: t("Time"),
          cell: ({ row }: any) => date(row.original.created_at),
          size: 180,
        },
        {
          accessorKey: "entity_id",
          cell: ({ row }: any) =>
            row.original.detail?.name ||
            row.original.detail?.record?.name ||
            row.original.entity_id,
          header: t("Record"),
          size: 220,
        },
      ];
    return [
      { accessorKey: "id", header: t("Run"), size: 200 },
      {
        id: "time",
        header: t("Time"),
        cell: ({ row }: any) => date(row.original.completed_at),
        size: 180,
      },
      { accessorKey: "check_count", header: t("Checks"), size: 100 },
      {
        accessorKey: "failure_count",
        header: t("Unsuccessful checks"),
        size: 150,
      },
      { accessorKey: "duration_ms", header: t("Duration (ms)"), size: 140 },
    ];
  }, [resource, t, content, date]);
  const rows = (resource === "pipeline" ? data?.runs : data?.items) || [],
    filtered = rows.filter((r: RecordData) =>
      JSON.stringify(r).toLowerCase().includes(search.toLowerCase()),
    );
  const creatable = ["services", "incidents", "maintenance"].includes(resource);
  return (
    <Shell admin>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("Status administration")}
          </h1>
        </div>
        {session && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4" />
            <span>{session.user.email}</span>
          </div>
        )}
      </div>
      {verifying ? (
        <Loading />
      ) : !session ? (
        <Panel title="Administrator sign-in">
          {!available && (
            <ErrorState
              retry={() => location.reload()}
              message="Session verification is unavailable. Retry before saving."
            />
          )}
          <div className="flex flex-col items-start gap-4">
            <p className="text-sm text-muted-foreground">
              {t(
                "Only the verified status administrator can manage this page.",
              )}
            </p>
            <Button
              type="button"
              nativeButton={false}
              render={
                <a
                  href={
                    SSO +
                    "/login?continue=" +
                    encodeURIComponent(SSO + "/status-admin")
                  }
                />
              }
            >
              <LogIn />
              {t("Continue with Rifzki ID")}
            </Button>
          </div>
        </Panel>
      ) : (
        <>
          {!available && (
            <Alert variant="warning">
              <AlertTitle>{t("Session verification unavailable")}</AlertTitle>
              <AlertDescription>
                {t(
                  "Changes are disabled until the session can be verified again.",
                )}
              </AlertDescription>
            </Alert>
          )}
          <Tabs
            value={resource}
            onValueChange={(v) => {
              setResource(v as Resource);
              setSearch("");
              setData(null);
              setPage(0);
            }}
          >
            <div className="min-w-0 overflow-x-auto">
              <TabsList variant="line">
                {(
                  [
                    "services",
                    "incidents",
                    "maintenance",
                    "pipeline",
                    "audit",
                  ] as Resource[]
                ).map((r) => (
                  <TabsTrigger key={r} value={r}>
                    {t(
                      {
                        services: "Services",
                        incidents: "Incidents",
                        maintenance: "Maintenance",
                        pipeline: "Monitoring health",
                        audit: "Audit log",
                      }[r],
                    )}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </Tabs>
          {resource === "pipeline" && data && (
            <Panel title="Monitoring pipeline">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm">
                    cron-job.org → GitHub Actions → Rifzki ID
                  </p>
                  <StateBadge state={data.status} />
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("Last successful collection")}:{" "}
                  {date(data.lastRun?.completed_at)}. {t("Check interval")}: 5{" "}
                  {t("minutes")}.
                </p>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "The scheduler dispatch token must remain valid. No monitoring token is stored in the browser.",
                  )}
                </p>
                <a
                  href="https://github.com/rifzkiadiyaksa/upptime/actions/workflows/monitor.yml"
                  className="flex items-center gap-1 text-sm underline"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("View monitoring runs")}
                  <ArrowUpRight className="size-3" />
                </a>
              </div>
            </Panel>
          )}
          <Panel
            title={
              {
                services: "Services",
                incidents: "Incidents",
                maintenance: "Maintenance",
                pipeline: "Recent runs",
                audit: "Audit log",
              }[resource]
            }
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="icon-sm"
                  variant="outline"
                  disabled={loading}
                  aria-label={t("Refresh")}
                  onClick={refresh}
                >
                  <RefreshCw />
                </Button>
                {resource !== "services" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!rows.length}
                    onClick={() =>
                      downloadCsv(
                        "rifzki-" + resource,
                        Object.keys(rows[0]),
                        rows.map((r: RecordData) =>
                          Object.values(r).map((v) =>
                            typeof v === "object" ? JSON.stringify(v) : v,
                          ),
                        ),
                      )
                    }
                  >
                    <Download />
                    {t("Export")}
                  </Button>
                )}
                {creatable && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={!available}
                    onClick={() => setEditor({})}
                  >
                    <Plus />
                    {t("Add new")}
                  </Button>
                )}
              </div>
            }
          >
            <div className="flex min-w-0 flex-col gap-4">
              {resource !== "services" && (
                <Input
                  aria-label={t("Search records")}
                  placeholder={t("Search records")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              )}
              {error ? (
                <ErrorState retry={refresh} />
              ) : loading && !data ? (
                <Loading />
              ) : resource === "services" ? (
                <ServiceManager
                  rows={data?.items || []}
                  disabled={!available || loading}
                  edit={(s) => setEditor(s)}
                  apply={async (operation, targets) => {
                    if (!available) throw Error("Session unavailable");
                    const res = await call("/admin/services", {
                      method: "POST",
                      body: JSON.stringify({ operation, targets }),
                    });
                    if (res.changed !== targets.length)
                      throw Error("Refresh and retry");
                    await refresh();
                  }}
                />
              ) : (
                <Grid
                  key={resource + search}
                  rows={filtered}
                  columns={columns}
                  paginate={resource !== "incidents"}
                />
              )}{" "}
              {resource === "incidents" && data && (
                <div className="flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!page}
                    onClick={() => setPage(page - 1)}
                  >
                    {t("Previous")}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {page + 1} /{" "}
                    {Math.max(1, Math.ceil((data.total || 0) / 10))}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={(page + 1) * 10 >= data.total}
                    onClick={() => setPage(page + 1)}
                  >
                    {t("Next")}
                  </Button>
                </div>
              )}
            </div>
          </Panel>
          {editor && (
            <Editor
              key={resource + (editor.id || "new")}
              resource={resource}
              record={editor}
              services={services}
              close={() => setEditor(null)}
              save={save}
            />
          )}
        </>
      )}
    </Shell>
  );
}
