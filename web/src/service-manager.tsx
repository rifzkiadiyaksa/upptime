import { LocalizedDialogContent as DialogContent } from "./localized-dialog";
import { useState, useMemo } from "react";
import {
  Trash2,
  RotateCcw,
  Ellipsis,
  Pause,
  Play,
  Eye,
  EyeOff,
  Pencil,
  Copy,
  Download,
  ChevronDown,
  ArrowUpDown,
} from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import type { DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useI18n, useDate } from "./i18n";
import { Grid } from "./grid";
import { StateBadge, LABELS } from "./shared";
import { downloadCsv } from "./lib/api";
import type { Service } from "./types";

const actions = {
  pause: ["Pause", Pause],
  resume: ["Resume", Play],
  hide: ["Hide", EyeOff],
  publish: ["Publish", Eye],
  delete: ["Delete", Trash2],
  restore: ["Restore", RotateCcw],
} as const;
type Action = keyof typeof actions;
type Change = { action: Action; items: Service[] };
function state(s: Service) {
  if (s.deletedAt) return "deleted";
  if (!s.enabled) return "paused";
  return s.checkedAt && Date.now() - Date.parse(s.checkedAt) < 720000
    ? s.status
    : "unknown";
}
function exportRows(
  rows: Service[],
  t: (s: string) => string,
  content: (r: any, field: string) => string,
) {
  downloadCsv(
    "trust-services",
    [
      t("Service"),
      t("Group"),
      "URL",
      t("Status"),
      t("Public"),
      t("Response time") + " (ms)",
      t("Last checked"),
      t("Deleted"),
    ],
    rows.map((s) => [
      content(s, "name"),
      content(s, "group"),
      s.url,
      t(LABELS[state(s)] || state(s)),
      s.isPublic,
      s.responseMs,
      s.checkedAt,
      s.deletedAt,
    ]),
  );
}
export function ServiceManager({
  rows,
  disabled,
  edit,
  apply,
}: {
  rows: Service[];
  disabled: boolean;
  edit: (s: Partial<Service>) => void;
  apply: (
    operation: Action,
    targets: { id: string; version: number }[],
  ) => Promise<void>;
}) {
  const { t, content, locale } = useI18n(),
    date = useDate();
  const [trash, setTrash] = useState(false),
    [search, setSearch] = useState(""),
    [group, setGroup] = useState(""),
    [status, setStatus] = useState(""),
    [sort, setSort] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [change, setChange] = useState<Change | null>(null),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const source = rows.filter((s) => Boolean(s.deletedAt) === trash);
  const groups = [...new Set(source.map((s) => s.group))].sort();
  const visible = source.filter(
    (s) =>
      (!group || s.group === group) &&
      (!status ||
        (status === "private"
          ? !s.isPublic
          : status === "public"
            ? s.isPublic
            : state(s) === status)) &&
      [
        content(s, "name"),
        s.url,
        content(s, "group"),
        s.slug,
        content(s, "description"),
        JSON.stringify(s.translations || {}),
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  if (sort === "name")
    visible.sort((a, b) =>
      content(a, "name").localeCompare(content(b, "name"), locale),
    );
  if (sort === "slow")
    visible.sort((a, b) => (b.responseMs ?? -1) - (a.responseMs ?? -1));
  if (sort === "recent")
    visible.sort(
      (a, b) =>
        Date.parse(b.deletedAt || b.createdAt) -
        Date.parse(a.deletedAt || a.createdAt),
    );
  const picked = visible.filter((s) => selected.includes(s.id));
  function clear() {
    setSelected([]);
    setGroup("");
    setSearch("");
    setStatus("");
    setSort("");
  }
  function ask(action: Action, items: Service[]) {
    setError("");
    setChange({ action, items });
  }
  async function confirm() {
    if (!change || pending || disabled) return;
    setPending(true);
    try {
      await apply(
        change.action,
        change.items.map(({ id, version }) => ({ id, version })),
      );
      setSelected([]);
      setChange(null);
      toast.success(t("Changes saved"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  function options(items: Service[]) {
    const list: Action[] = trash
      ? ["restore"]
      : ["pause", "resume", "hide", "publish", "delete"];
    return list.map((k) => {
      const subset = items.filter((s) =>
        k === "pause"
          ? s.enabled
          : k === "resume"
            ? !s.enabled
            : k === "hide"
              ? s.isPublic
              : k === "publish"
                ? !s.isPublic
                : true,
      );
      if (!subset.length) return null;
      const [label, Icon] = actions[k];
      return (
        <DropdownMenuItem
          key={k}
          variant={k === "delete" ? "destructive" : "default"}
          onClick={() => ask(k, subset)}
        >
          <Icon />
          {t(label)}
          {items.length > 1 ? " (" + subset.length + ")" : ""}
        </DropdownMenuItem>
      );
    });
  }
  const columns = useMemo<ColumnDef<DataGridFeatures, Service>[]>(
    () => [
      {
        id: "choose",
        size: 42,
        header: () => (
          <Checkbox
            aria-label={t("Select filtered services")}
            checked={!!visible.length && picked.length === visible.length}
            indeterminate={picked.length > 0 && picked.length < visible.length}
            onCheckedChange={(v) =>
              setSelected(v ? visible.map((s) => s.id) : [])
            }
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            aria-label={content(row.original, "name")}
            checked={selected.includes(row.original.id)}
            onCheckedChange={(v) =>
              setSelected((old) =>
                v
                  ? [...old, row.original.id]
                  : old.filter((id) => id !== row.original.id),
              )
            }
          />
        ),
      },
      {
        accessorKey: "name",
        size: 240,
        header: t("Service"),
        cell: ({ row: { original: s } }) => (
          <div className="flex flex-col gap-1">
            <span className="font-medium" title={s.url}>
              {content(s, "name")}
            </span>
            <span className="text-xs text-muted-foreground">
              {content(s, "group")}
              {!s.isPublic && !trash ? " · " + t("Private") : ""}
            </span>
          </div>
        ),
      },
      {
        id: "status",
        size: 150,
        header: t("Status"),
        cell: ({ row }) =>
          trash ? t("Deleted") : <StateBadge state={state(row.original)} />,
      },
      {
        id: "response",
        size: 116,
        header: t("Response time"),
        cell: ({ row: { original: s } }) =>
          s.responseMs == null ||
          ["unknown", "paused", "deleted"].includes(state(s))
            ? "—"
            : s.responseMs + " ms",
      },
      {
        id: "date",
        size: 160,
        header: t(trash ? "Deleted" : "Last checked"),
        cell: ({ row: { original: s } }) => date(s.deletedAt || s.checkedAt),
      },
      {
        id: "actions",
        size: 190,
        header: t("Actions"),
        cell: ({ row: { original: s } }) =>
          trash ? (
            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => ask("restore", [s])}
            >
              <RotateCcw />
              {t("Restore")}
            </Button>
          ) : (
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={() => edit(s)}
              >
                <Pencil />
                {t("Edit")}
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={disabled}
                className="text-destructive"
                aria-label={t("Delete") + " " + content(s, "name")}
                title={t("Delete")}
                onClick={() => ask("delete", [s])}
              >
                <Trash2 />
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      disabled={disabled}
                      aria-label={t("Actions") + " " + content(s, "name")}
                    />
                  }
                >
                  <Ellipsis />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() =>
                      edit({
                        ...s,
                        id: undefined,
                        version: undefined,
                        slug: "",
                        name: s.name + " (2)",
                        translations:
                          s.translations &&
                          Object.fromEntries(
                            Object.entries(s.translations).map(
                              ([language, fields]) => [
                                language,
                                {
                                  ...fields,
                                  name: (fields?.name || s.name) + " (2)",
                                },
                              ],
                            ),
                          ),
                        url: "",
                        enabled: false,
                        isPublic: false,
                      })
                    }
                  >
                    <Copy />
                    {t("Duplicate")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {options([s])}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ),
      },
    ],
    [
      rows,
      selected,
      trash,
      status,
      group,
      search,
      sort,
      t,
      content,
      locale,
      date,
      disabled,
    ],
  );
  const selectStyle =
    "h-9 max-w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground";
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-44 flex-1">
          <Input
            aria-label={t("Search records")}
            placeholder={t("Search records")}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setSelected([]);
            }}
          />
        </div>
        <select
          className={selectStyle}
          aria-label={t("Group")}
          value={group}
          onChange={(e) => {
            setGroup(e.target.value);
            setSelected([]);
          }}
        >
          <option value="">{t("All groups")}</option>
          {groups.map((g) => (
            <option key={g} value={g}>
              {content(
                source.find((s) => s.group === g),
                "group",
              )}
            </option>
          ))}
        </select>
        {!trash && (
          <select
            className={selectStyle}
            aria-label={t("Status")}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setSelected([]);
            }}
          >
            <option value="">{t("All statuses")}</option>
            {[...new Set(source.map(state)), "public", "private"].map((st) => (
              <option key={st} value={st}>
                {t(LABELS[st] || st[0].toUpperCase() + st.slice(1))}
              </option>
            ))}
          </select>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="sm" variant="outline" />}>
            <ArrowUpDown />
            {t(
              sort === "name"
                ? "Service"
                : sort === "slow"
                  ? "Slowest first"
                  : sort === "recent"
                    ? "Newest first"
                    : "Sort",
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {[
              ["", "Default"],
              ["name", "Service"],
              ["slow", "Slowest first"],
              ["recent", "Newest first"],
            ].map(([k, label]) => (
              <DropdownMenuItem key={k} onClick={() => setSort(k)}>
                {t(label)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          size="sm"
          variant={trash ? "secondary" : "outline"}
          onClick={() => {
            clear();
            setTrash(!trash);
          }}
        >
          <Trash2 />
          {trash
            ? t("Services")
            : t("Trash") + " (" + rows.filter((s) => s.deletedAt).length + ")"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>
          {visible.length} {t("of")} {source.length} · {picked.length}{" "}
          {t("selected")}
        </span>
        {(group || status || search || sort || picked.length > 0) && (
          <Button size="sm" variant="ghost" onClick={clear}>
            {t("Reset")}
          </Button>
        )}
        {picked.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button size="sm" variant="outline" disabled={disabled} />
              }
            >
              {t("Bulk actions")}
              <ChevronDown />
            </DropdownMenuTrigger>
            <DropdownMenuContent>{options(picked)}</DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button
          className="ml-auto"
          size="sm"
          variant="ghost"
          disabled={!visible.length}
          onClick={() =>
            exportRows(picked.length ? picked : visible, t, content)
          }
        >
          <Download />
          {t("Export")} ({picked.length || visible.length})
        </Button>
      </div>
      <Grid
        key={JSON.stringify([
          trash,
          group,
          search,
          status,
          sort,
          visible.length,
        ])}
        rows={visible}
        columns={columns}
      />
      {change && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !pending) setChange(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {t(actions[change.action][0])} · {change.items.length}{" "}
                {t("Services")}
              </DialogTitle>
              <DialogDescription>
                {t(
                  change.action === "delete"
                    ? "Monitoring stops and public listings disappear. History is retained in Trash."
                    : change.action === "restore"
                      ? "Restored services stay paused and private until you enable them."
                      : "Confirm changes to these services.",
                )}
              </DialogDescription>
            </DialogHeader>
            <ul className="max-h-52 overflow-auto text-sm">
              {change.items.map((s) => (
                <li className="break-all border-b py-2" key={s.id}>
                  {content(s, "name")} · {content(s, "group")}
                </li>
              ))}
            </ul>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {t(error)}
              </p>
            )}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => setChange(null)}
              >
                {t("Cancel")}
              </Button>
              <Button
                disabled={pending || disabled}
                variant={change.action === "delete" ? "destructive" : "default"}
                onClick={confirm}
              >
                {t(actions[change.action][0])}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
