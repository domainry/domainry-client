export type LocalProject = { id: number; workspaceId: string; path: string; name: string };

export function projectList(home: string, selected: string[]): LocalProject[] {
  const result: LocalProject[] = [{ id: 1, workspaceId: 'local', path: home, name: '本机工作区' }];
  const ids = new Set([1]);
  for (const path of new Set(selected)) {
    if (!path || path === home) continue;
    // Stable IDs for Deck's numeric project contract. The canonical path, never
    // this identifier, is the authorization boundary and session binding.
    let hash = 2166136261;
    for (const ch of new TextEncoder().encode(path)) hash = Math.imul(hash ^ ch, 16777619);
    const id = (hash >>> 0) + 2;
    if (ids.has(id)) throw Error('项目编号冲突');
    ids.add(id);
    result.push({ id, workspaceId: 'local-' + id, path, name: path.split(/[/\\]/).pop() || path });
  }
  return result;
}

export function projectContaining(projects: LocalProject[], path: string) {
  const normalize = (value: string) => value.replaceAll('\\', '/');
  const target = normalize(path);
  return projects
    .filter((p) => target === normalize(p.path) || target.startsWith(normalize(p.path) + '/'))
    .sort((a, b) => b.path.length - a.path.length)[0];
}
