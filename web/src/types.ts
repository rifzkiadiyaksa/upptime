export type Translations = Partial<
  Record<"en-US" | "id-ID", Record<string, string>>
>;
export type Service = {
  translations?: Translations;
  id: string;
  slug: string;
  name: string;
  url: string;
  group: string;
  description: string;
  enabled: boolean;
  isPublic: boolean;
  deletedAt?: string | null;
  expectedMin: number;
  expectedMax: number;
  timeoutMs: number;
  failureThreshold: number;
  version: number;
  status: string;
  checkedAt: string | null;
  responseMs: number | null;
  httpStatus: number | null;
  reason: string;
  createdAt: string;
  daily?: Day[];
};
export type Day = {
  date: string;
  healthy: number;
  failed: number;
  degraded: number;
  planned: number;
  unknown: number;
  responseSum: number;
  responseCount: number;
};
export type Incident = {
  translations?: Translations;
  id: string;
  title: string;
  description: string;
  phase: string;
  impact: string;
  serviceIds: string[];
  source: string;
  startedAt: string;
  resolvedAt: string | null;
  rootCause: string;
  version: number;
  updates: {
    translations?: Translations;
    id: string;
    phase: string;
    message: string;
    at: string;
  }[];
};
export type Maintenance = {
  translations?: Translations;
  id: string;
  title: string;
  description: string;
  serviceIds: string[];
  startsAt: string;
  endsAt: string;
  cancelled: boolean;
  version: number;
  phase: string;
};
export type Pipeline = {
  scheduler: string;
  collector: string;
  intervalSeconds: number;
  status: string;
  lastRun: null | {
    id: string;
    completed_at: string;
    cycle_at: string;
    check_count: number;
    failure_count: number;
    duration_ms: number;
  };
  retention: { rawDays: number; dailyDays: number };
};
export type Snapshot = {
  generatedAt: string;
  services: Service[];
  incidents: Incident[];
  maintenance: Maintenance[];
  monitor: Pipeline;
};
