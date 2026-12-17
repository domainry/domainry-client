import type { WorkspaceEvent } from '@praxis/protocol';
import { createRunTimings, type RunTiming } from './runTimings.js';

// Prefix recovery replaces an array, while live events append to it.
const index = new WeakMap<WorkspaceEvent[], { count: number; timings: ReturnType<typeof createRunTimings> }>();

export function collectUsage(events: ReadonlyMap<string, WorkspaceEvent[]>) {
  const rows: RunTiming[] = [];
  for (const [id, history] of events) {
    let entry = index.get(history);
    if (!entry) {
      entry = { count: 0, timings: createRunTimings(id) };
      index.set(history, entry);
    }
    while (entry.count < history.length) entry.timings.append(history[entry.count++]!);
    for (const row of entry.timings.snapshot()) rows.push(row);
  }
  return rows;
}

function median(samples: number[]) {
  if (!samples.length) return undefined;
  samples.sort((a, b) => a - b);
  const middle = Math.floor(samples.length / 2);
  return samples.length % 2 ? samples[middle] : (samples[middle - 1]! + samples[middle]!) / 2;
}

export function summarizeUsage(rows: RunTiming[], days: number, now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - days + 1);
  const counts = { completed: 0, failed: 0, cancelled: 0, pending: 0 };
  const first: number[] = [];
  const totals: number[] = [];
  for (const row of rows) {
    if (days && row.started < start.getTime()) continue;
    if (row.status === 'completed') {
      counts.completed++;
      if (row.firstTextMs !== undefined) first.push(row.firstTextMs);
      if (row.totalMs !== undefined) totals.push(row.totalMs);
    } else if (row.status === 'failed') counts.failed++;
    else if (row.status === 'cancelled') counts.cancelled++;
    else counts.pending++;
  }
  return { ...counts, firstMs: median(first), totalMs: median(totals), replies: first.length };
}
