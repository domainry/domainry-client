interface SessionDataRevision {
  updatedAt?: unknown;
}

function toTimestamp(value: unknown): number | null {
  if (value instanceof Date) {
    const timestamp = value.getTime();
    return Number.isFinite(timestamp) ? timestamp : null;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const timestamp = new Date(value).getTime();
    return Number.isFinite(timestamp) ? timestamp : null;
  }
  return null;
}

/**
 * FullServer snapshots and live session events can complete out of order after
 * a reconnect. Never allow an older authoritative row to roll a newer event
 * back from completed to running (or regress any other persisted field).
 */
export function isOlderSessionData(
  current: SessionDataRevision,
  incoming: SessionDataRevision,
): boolean {
  const currentUpdatedAt = toTimestamp(current.updatedAt);
  const incomingUpdatedAt = toTimestamp(incoming.updatedAt);
  return (
    currentUpdatedAt !== null &&
    incomingUpdatedAt !== null &&
    incomingUpdatedAt < currentUpdatedAt
  );
}
