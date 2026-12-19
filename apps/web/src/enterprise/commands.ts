import { skillInvocation } from './skills.js';
import type { LocalCodeRuntime } from '../zcode/localCodeRuntime.js';

type Request = { projectId?: number; projectPath?: string; query?: string; cliAgent?: string };
type FileEntry = { name: string; isDirectory: boolean; size: number };
const validName = /^[a-zA-Z0-9_-]+$/;
const maxBytes = 100 * 1024;

function parseMarkdown(raw: string) {
  const text = raw.replace(/\r\n/g, '\n').trim();
  const header = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  const content = text.slice(header?.[0].length ?? 0).trim();
  const description =
    header?.[1]
      ?.match(/^description:[ \t]*(.+)$/m)?.[1]
      ?.trim()
      .replace(/^(['"])(.*)\1$/, '$2') || content.split('\n', 1)[0];
  return { content, description: description?.slice(0, 200) };
}

// Only use the active grant's file API. In particular, never resolve a renderer-supplied
// project path against the desktop process's home directory.
export async function projectCommands(
  runtime: Pick<LocalCodeRuntime, 'authorizedDirectory' | 'files' | 'cliSkills'> & { projectId?: number },
  request: Request,
) {
  if (
    (request.projectId != null && request.projectId !== (runtime.projectId ?? 1)) ||
    (request.projectPath && request.projectPath !== runtime.authorizedDirectory)
  )
    throw Error('项目未授权');
  const claude = request.cliAgent === 'claudecode/default';
  if (request.cliAgent && !claude && request.cliAgent !== 'codex/default') throw Error('未知 CLI');
  const query = request.query?.trim().toLowerCase() ?? '';
  const list = async (path: string) =>
    (await runtime.files('listDirectory', path).catch(() => [])) as FileEntry[];
  const sources = new Map<string, string>();
  const pending = [{ path: '.verdent/commands', prefix: '' }];
  for (let i = 0; i < pending.length; i++) {
    const { path, prefix } = pending[i]!;
    for (const entry of await list(path)) {
      const name = entry.isDirectory ? entry.name : entry.name.replace(/\.md$/, '');
      const title = prefix + name;
      if (!validName.test(name) || title.length > 50) continue;
      if (entry.isDirectory) {
        if (pending.length < 128) pending.push({ path: path + '/' + name, prefix: title + ':' });
      } else if (
        entry.name.endsWith('.md') &&
        entry.size <= maxBytes &&
        title.toLowerCase().includes(query)
      ) {
        sources.set(title, path + '/' + entry.name);
      }
    }
  }
  const commands = [];
  const skills = await runtime.cliSkills(claude ? 'Claude Code' : 'Codex');
  for (const { name, scope, description, revision } of skills) {
    const start = name.toLowerCase().indexOf(query);
    if (start < 0 || !validName.test(name) || sources.has(name)) continue;
    const project = scope !== 'user' && scope !== 'deck';
    const { path, content } = skillInvocation({ name, scope, revision }, claude);
    commands.push({
      key: name,
      title: name,
      description,
      isProjectCommand: project,
      isPlugin: false,
      filePath: project ? runtime.authorizedDirectory + '/' + path : '',
      highlights: query ? [[start, start + query.length]] : [],
      content,
    });
  }
  const matches = [...sources].sort(([a], [b]) => a.localeCompare(b));
  for (let i = 0; i < matches.length; i += 5) {
    const batch = await Promise.all(
      matches.slice(i, i + 5).map(async ([title, path]) => {
        const raw = await runtime.files('readFile', path).catch(() => null);
        if (typeof raw !== 'string' || raw.length > maxBytes || raw.includes('\0')) return;
        const markdown = parseMarkdown(raw);
        if (!markdown.content) return;
        const start = title.toLowerCase().indexOf(query);
        return {
          key: title,
          title,
          filePath: runtime.authorizedDirectory + '/' + path,
          isProjectCommand: true,
          isPlugin: false,
          description: markdown.description,
          highlights: query ? [[start, start + query.length]] : [],
          content: markdown.content,
        };
      }),
    );
    for (const entry of batch) if (entry) commands.push(entry);
  }
  return { commands: commands.sort((a, b) => a.title.localeCompare(b.title)) };
}
