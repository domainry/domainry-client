import { describe, expect, it } from 'vitest';
import {
  buildMCPConfigSignature,
  detectMCPAuthKind,
  detectMCPAuthKindFromConfig,
  createMCPServerRuntimeProfile,
  normalizeMCPScopes,
} from '../MCPAuth.js';

describe('detectMCPAuthKind', () => {
  it('returns httpStaticToken for HTTP server with Authorization header', () => {
    expect(
      detectMCPAuthKind({ url: 'https://example.com/mcp', headers: { Authorization: 'Bearer x' } }),
    ).toBe('httpStaticToken');
  });

  it('returns httpOAuth when OAuth config and Authorization header are both present', () => {
    expect(
      detectMCPAuthKind({
        url: 'https://example.com/mcp',
        headers: { Authorization: 'Bearer oauth-token' },
        oauth: { clientId: 'client-id' },
      }),
    ).toBe('httpOAuth');
  });

  it('uses top-level scopes as explicit OAuth config', () => {
    expect(
      detectMCPAuthKind({
        url: 'https://example.com/mcp',
        headers: { Authorization: 'Bearer static-token' },
        scopes: ['read'],
      }),
    ).toBe('httpOAuth');
  });

  it('does not treat legacy nested oauth.scopes as OAuth config', () => {
    const legacyConfig = {
      url: 'https://example.com/mcp',
      headers: { Authorization: 'Bearer static-token' },
      oauth: { scopes: ['read'] },
    };

    expect(detectMCPAuthKind(legacyConfig)).toBe('httpStaticToken');
  });

  it('returns httpStaticToken for case-insensitive Authorization header', () => {
    expect(
      detectMCPAuthKind({ url: 'https://example.com/mcp', headers: { authorization: 'Bearer x' } }),
    ).toBe('httpStaticToken');
  });

  it('returns httpOAuth for HTTP server without Authorization header', () => {
    expect(detectMCPAuthKind({ url: 'https://example.com/mcp' })).toBe('httpOAuth');
  });

  it('returns httpOAuth for HTTP server with non-auth headers', () => {
    expect(
      detectMCPAuthKind({ url: 'https://example.com/mcp', headers: { 'X-Custom': 'value' } }),
    ).toBe('httpOAuth');
  });

  it('returns httpOAuth for SSE server without Authorization header', () => {
    expect(
      detectMCPAuthKind({
        url: 'https://example.com/sse',
        transportType: 'sse',
      }),
    ).toBe('httpOAuth');
  });

  it('returns httpStaticToken for SSE server with Authorization header', () => {
    expect(
      detectMCPAuthKind({
        url: 'https://example.com/sse',
        transportType: 'sse',
        headers: { Authorization: 'Bearer x' },
      }),
    ).toBe('httpStaticToken');
  });

  it('returns none for plain stdio server (node)', () => {
    expect(detectMCPAuthKind({ command: 'node', args: ['server.js'] })).toBe('none');
  });

  it('returns none for stdio server with npx', () => {
    expect(detectMCPAuthKind({ command: 'npx', args: ['-y', '@supabase/mcp-server'] })).toBe(
      'none',
    );
  });

  it('returns none for stdio server with uvx', () => {
    expect(detectMCPAuthKind({ command: 'uvx', args: ['some-tool'] })).toBe('none');
  });

  it('returns none for npx mcp-remote (no longer mcpRemoteStdio)', () => {
    expect(
      detectMCPAuthKind({
        command: 'npx',
        args: ['mcp-remote', 'https://remote-server.example.com/mcp'],
      }),
    ).toBe('none');
  });

  it('returns none for npx mcp-remote with version', () => {
    expect(
      detectMCPAuthKind({
        command: 'npx',
        args: ['mcp-remote@latest', 'https://remote-server.example.com/mcp'],
      }),
    ).toBe('none');
  });
});

describe('normalizeMCPScopes', () => {
  it('trims, removes blanks, de-duplicates, and sorts scopes', () => {
    expect(normalizeMCPScopes([' write ', '', 'read', 'write', '  '])).toEqual([
      'read',
      'write',
    ]);
  });
});

describe('buildMCPConfigSignature', () => {
  it('uses the normalized scope set in the config signature', () => {
    const canonical = buildMCPConfigSignature({
      url: 'https://example.com/mcp',
      scopes: ['write', ' read ', 'write'],
    });

    expect(
      buildMCPConfigSignature({
        url: 'https://example.com/mcp',
        scopes: ['read', 'write'],
      }),
    ).toBe(canonical);
    expect(
      buildMCPConfigSignature({
        url: 'https://example.com/mcp',
        scopes: ['read'],
      }),
    ).not.toBe(canonical);
  });
});

describe('detectMCPAuthKindFromConfig', () => {
  it('keeps legacy compatibility for callers using the old helper', () => {
    expect(detectMCPAuthKind({ url: 'https://example.com/mcp' })).toBe(
      detectMCPAuthKindFromConfig({ url: 'https://example.com/mcp' }),
    );
  });
});

describe('createMCPServerRuntimeProfile', () => {
  it('builds profile with supportsAuth=false for stdio', () => {
    const profile = createMCPServerRuntimeProfile('test-stdio', {
      command: 'npx',
      args: ['-y', '@supabase/mcp-server'],
    });
    expect(profile.serverName).toBe('test-stdio');
    expect(profile.transport).toBe('stdio');
    expect(profile.authKind).toBe('none');
    expect(profile.supportsAuth).toBe(false);
  });

  it('builds profile with supportsAuth=true for httpOAuth', () => {
    const profile = createMCPServerRuntimeProfile('test-http', {
      url: 'https://example.com/mcp',
    });
    expect(profile.transport).toBe('http');
    expect(profile.authKind).toBe('httpOAuth');
    expect(profile.supportsAuth).toBe(true);
  });

  it('builds profile with supportsAuth=true for httpStaticToken', () => {
    const profile = createMCPServerRuntimeProfile('test-token', {
      url: 'https://example.com/mcp',
      headers: { Authorization: 'Bearer token' },
    });
    expect(profile.transport).toBe('http');
    expect(profile.authKind).toBe('httpStaticToken');
    expect(profile.supportsAuth).toBe(true);
  });

  it('builds profile with httpOAuth when OAuth config has an injected Authorization header', () => {
    const profile = createMCPServerRuntimeProfile('test-oauth-token', {
      url: 'https://example.com/mcp',
      headers: { Authorization: 'Bearer oauth-token' },
      oauth: { clientId: 'client-id' },
    });
    expect(profile.transport).toBe('http');
    expect(profile.authKind).toBe('httpOAuth');
    expect(profile.supportsAuth).toBe(true);
  });

  it('builds profile with transport=sse when transportType is specified', () => {
    const profile = createMCPServerRuntimeProfile('test-sse', {
      url: 'https://example.com/sse',
      transportType: 'sse',
    });
    expect(profile.transport).toBe('sse');
    expect(profile.authKind).toBe('httpOAuth');
    expect(profile.supportsAuth).toBe(true);
  });

  it('npx mcp-remote profile has supportsAuth=false', () => {
    const profile = createMCPServerRuntimeProfile('test-remote', {
      command: 'npx',
      args: ['mcp-remote', 'https://remote.example.com/mcp'],
    });
    expect(profile.transport).toBe('stdio');
    expect(profile.authKind).toBe('none');
    expect(profile.supportsAuth).toBe(false);
  });
});
