function patchPath(value: string) {
  if (!value.startsWith('"')) return value.slice(2);
  const bytes = value.slice(1, -1).replace(/\\([0-7]{3}|.)/g, (_, code: string) =>
    code.length === 3 ? String.fromCharCode(parseInt(code, 8)) :
      ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', a: '\x07' } as Record<string, string>)[code] ?? code,
  );
  return new TextDecoder().decode(Uint8Array.from(bytes.slice(2), c => c.charCodeAt(0)));
}

export function indexWorkspaceDiff({ patch, truncated }: { patch: string; truncated: boolean }) {
  const files = new Map<string, { patch: string; added: number; removed: number }>();
  const parts = patch.split(/^(?=diff --git )/m);
  if (truncated) parts.pop();
  for (const part of parts) {
    const hunk = part.indexOf('\n@@ ');
    const headers = part.slice(0, hunk < 0 ? undefined : hunk);
    const paths = /^--- (.+)\n\+\+\+ (.+)$/m.exec(headers);
    if (!paths?.[1] || !paths[2]) continue;
    const path = patchPath((paths[2] === '/dev/null' ? paths[1] : paths[2]).replace(/\t$/, ''));
    const body = hunk < 0 ? '' : part.slice(hunk);
    files.set(path, {
      patch: part,
      added: body.match(/^\+/gm)?.length ?? 0,
      removed: body.match(/^-/gm)?.length ?? 0,
    });
  }
  return files;
}
