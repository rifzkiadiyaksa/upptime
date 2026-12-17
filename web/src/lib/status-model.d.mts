import type { Snapshot } from "../types";
export const FRESH_MS: number;
export function collectionDelayed(
  snapshot: Snapshot | null,
  now: number,
): boolean;
export function latencyBuckets(
  checks: { at: string; ms: number | null; result: string }[],
  now: number,
): { at: string; ms: number | null; count: number; sum: number }[];
