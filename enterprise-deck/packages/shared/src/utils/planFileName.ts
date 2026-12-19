export function sanitizeFileName(name: string, maxLength = 50): string {
  return name
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, maxLength);
}

export function formatPlanFileName(sessionId: string, toolReqId: string, sanitizedTitle: string) {
  return `${sessionId}-${toolReqId}-${sanitizedTitle}.md`;
}

export function formatLegacyPlanFileName(sessionId: string, toolReqId: string, title: string) {
  return `${sessionId}-${toolReqId}-${title || 'plan'}.md`;
}
