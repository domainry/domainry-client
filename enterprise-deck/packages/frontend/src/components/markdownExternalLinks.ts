const ALLOWED_EXTERNAL_APP_PROTOCOLS = new Set(['feishu:', 'lark:']);

/**
 * External application links that are allowed to leave the Deck renderer.
 *
 * Keep this allowlist deliberately small. Assistant markdown is untrusted,
 * so unknown schemes must continue through the local-file probe instead of
 * reaching Electron's `shell.openExternal` path.
 */
export function isAllowedExternalAppLink(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (
      ALLOWED_EXTERNAL_APP_PROTOCOLS.has(parsed.protocol.toLowerCase()) &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}
