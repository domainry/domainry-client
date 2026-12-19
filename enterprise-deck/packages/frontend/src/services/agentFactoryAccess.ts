import type { UserContext } from '@verdent/main/types';

export function getAgentFactoryTeamId(context?: UserContext): string | undefined {
  return context?.type === 'team' ? context.teamId : undefined;
}

export function buildAgentFactoryHeaders(
  baseUrl: string,
  context?: UserContext,
  headers: Record<string, string> = {},
): Record<string, string> {
  const nextHeaders = withNgrokBypassHeader(baseUrl, headers);
  const teamId = getAgentFactoryTeamId(context);
  if (!teamId) {
    return nextHeaders;
  }
  return {
    ...nextHeaders,
    'X-Team-ID': teamId,
  };
}

function withNgrokBypassHeader(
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
