export function isMissingIPCMethod(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const message = 'message' in error ? String(error.message || '') : '';
  return message.includes('404') || message.includes('Not Found');
}

export function withNgrokBypassHeader(
  baseUrl: string,
  headers: Record<string, string> = {},
): Record<string, string> {
  try {
    const hostname = new URL(baseUrl).hostname;
    if (/ngrok(-free)?\.(app|dev|io)$/.test(hostname)) {
      return {
        ...headers,
        'ngrok-skip-browser-warning': 'true',
      };
    }
  } catch {
    return headers;
  }

  return headers;
}
