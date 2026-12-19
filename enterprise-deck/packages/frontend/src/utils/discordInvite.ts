export const DISCORD_INVITE_PERMISSIONS = '274878024768';

export const DISCORD_INVITE_PERMISSION_LABELS = [
  'Send Messages',
  'Read Message History',
  'View Channels',
  'Embed Links',
  'Attach Files',
  'Add Reactions',
  'Send Messages in Threads',
] as const;

export function parseDiscordClientIdFromToken(token: string): string | null {
  const trimmed = token.trim();
  if (!trimmed) return null;

  const firstPart = trimmed.split('.')[0];
  if (!firstPart) return null;

  try {
    const normalized = firstPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const decoded = atob(padded);
    return /^\d{17,20}$/.test(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

export function buildDiscordInviteUrl(clientId: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    scope: 'bot',
    permissions: DISCORD_INVITE_PERMISSIONS,
  });
  return `https://discord.com/api/oauth2/authorize?${params.toString()}`;
}

export function getDiscordInviteUrlFromToken(token: string): string | null {
  const clientId = parseDiscordClientIdFromToken(token);
  return clientId ? buildDiscordInviteUrl(clientId) : null;
}
