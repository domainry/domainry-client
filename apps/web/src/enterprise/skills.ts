import { approvedPlugins } from '../zcode/enterpriseCatalog.js';
import type { SkillData, SkillDetail } from '../../../../enterprise-deck/packages/shared/src/types/skill.js';
import type { LocalCodeRuntime } from '../zcode/localCodeRuntime.js';
import type { LocalProject } from './projects.js';

type Runtime = Pick<LocalCodeRuntime, 'deckProjects' | 'nativeSkills'>;
type Context = { projectId?: number; workspacePath?: string; cliAgent?: string; isRemote?: boolean };
type Native = Awaited<ReturnType<Runtime['nativeSkills']>>[number];
const agents = { 'codex/default': 'Codex', 'claudecode/default': 'Claude Code' } as const;
type Client = (typeof agents)[keyof typeof agents];

function resolveProject(runtime: Runtime, ctx: Context) {
  if (ctx.isRemote) throw Error('仅支持本机技能');
  if (ctx.projectId == null && !ctx.workspacePath) return;
  const project = runtime.deckProjects.find(p =>
    (ctx.projectId == null || p.id === ctx.projectId) && (!ctx.workspacePath || p.path === ctx.workspacePath));
  if (!project) throw Error('项目未授权');
  return project;
}

function clients(key?: string): Client[] {
  if (!key) return Object.values(agents);
  if (!Object.hasOwn(agents, key)) throw Error('请先选择 Codex 或 Claude Code');
  return [agents[key as keyof typeof agents]];
}

export function skillInvocation({ name, scope, revision }: Pick<Native, 'name' | 'scope' | 'revision'>, claude: boolean) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(name)) throw Error('无效的技能名称');
  if (scope === 'deck') {
    if (!revision || !/^[a-f0-9]{32}$/.test(revision)) throw Error('请重新选择技能');
    return { path: '', content: '[[deck-skill:' + name + ':' + revision + ']]' };
  }
  if (scope === 'user') return {
    path: '',
    content: claude ? '请调用已安装的 Skill /' + name + '。' : '请使用已安装的 Skill $' + name + '。',
  };
  if (scope !== 'project' && !(claude && scope === 'claude-project')) throw Error('技能来源不匹配');
  const path = (scope === 'project' ? '.agents' : '.claude') + '/skills/' + name + '/SKILL.md';
  return { path, content: '请读取并使用项目 Skill @' + JSON.stringify(path) + '。' };
}

function describe(entry: Native, client: Client, project?: LocalProject): SkillData {
  const imported = entry.scope === 'deck';
  const personal = imported || entry.scope === 'user';
  if (!personal && !project) throw Error('缺少技能所属项目');
  const { path } = skillInvocation(entry, client === 'Claude Code');
  const source = entry.scope === 'project' ? 'projectAgents' : personal ? 'agents' : 'project';
  const provider = source === 'projectAgents' ? 'agents' : client === 'Codex' ? 'codex' : 'claude';
  return {
    id: imported ? 'deck:' + entry.revision + ':' + entry.name : [provider, personal ? 'user' : project!.id, entry.name].join(':'),
    name: entry.name,
    displayName: entry.name,
    description: (imported ? 'Verdent' : provider === 'agents' ? '.agents' : client) + (entry.description ? ' · ' + entry.description : ''),
    source, level: personal ? 'global' : 'project', isUndeletable: !imported,
    path: path ? project!.path + '/' + path : '',
  };
}

export async function installedSkills(runtime: Runtime, ctx: Context = {}) {
  const project = resolveProject(runtime, ctx);
  const groups = await Promise.all(clients(ctx.cliAgent).map(async client =>
    (await runtime.nativeSkills(client, project?.path)).map(entry => describe(entry, client, project))));
  return Array.from(new Map(groups.flat().map(s => [s.id, s])).values());
}

export function searchInstalled(rows: SkillData[], query: string) {
  const q = query.trim().toLowerCase();
  return rows.flatMap(row => {
    const start = row.name.toLowerCase().indexOf(q);
    if (start < 0 && !row.description.toLowerCase().includes(q)) return [];
    const highlights: [number, number][] = start >= 0 && q ? [[start, start + q.length]] : [];
    return [{ ...row, highlights, score: start === 0 ? 2 : start > 0 ? 1 : 0 }];
  }).sort((a, b) => b.score - a.score);
}

export async function skillDetail(runtime: Runtime, id: string, ctx: Context = {}): Promise<SkillDetail> {
  const project = resolveProject(runtime, ctx);
  const managed = managedId(id);
  if (managed) {
    const [entry] = await runtime.nativeSkills('Codex', undefined, managed.name);
    if (!entry?.markdown || describe(entry, 'Codex').id !== id) throw Error('技能已变更，请刷新后重试');
    return { ...describe(entry, 'Codex'), isInstalled: true, markdown: entry.markdown };
  }
  const match = /^(agents|codex|claude):(user|[0-9]+):([a-zA-Z0-9_-]{1,100})$/.exec(id);
  if (!match || (match[2] !== 'user' && String(project?.id) !== match[2])) throw Error('技能不属于当前项目');
  const client = match[1] === 'claude' ? 'Claude Code' : 'Codex';
  const [entry] = await runtime.nativeSkills(client, project?.path, match[3]);
  if (!entry || describe(entry, client, project).id !== id) throw Error('技能已变更，请刷新后重试');
  if (!entry.markdown) throw Error('无法预览此技能，请检查文件大小、编码和敏感内容');
  return { ...describe(entry, client, project), isInstalled: true, markdown: entry.markdown };
}

// Re-read the selected CLI's effective catalog before sending. Never trust mention text or paths.
export async function skillPrompts(runtime: Runtime, project: LocalProject, key: string) {
  if (!key) throw Error('请先选择 CLI');
  const [client] = clients(key);
  const rows = await runtime.nativeSkills(client!, project.path);
  return new Map(rows.map(entry => [
    describe(entry, client!, project).id, skillInvocation(entry, client === 'Claude Code').content,
  ]));
}

// Enterprise package installation targets a managed runtime ticket. An approved
// package alone is not evidence of a skill installed in either native CLI.
export function enterpriseSkills(data: unknown, tenantId: string) {
  return approvedPlugins(data, tenantId).filter(item => item.kind === 'skill').map(item => ({
    id: item.key, skillKey: item.key, name: item.key, displayName: item.name,
    version: item.version, description: item.description, category: 'other',
    installStatus: 'catalog_only' as const,
  }));
}

export function managedId(id: string) {
  const match = /^deck:([a-f0-9]{32}):([a-zA-Z0-9_-]{1,100})$/.exec(id);
  return match ? { revision: match[1]!, name: match[2]! } : undefined;
}

type Importer = Pick<LocalCodeRuntime, 'changeSkill' | 'lifetime'>;
const selections = new WeakMap<Importer, Map<string, File>>();

export async function pickSkillPackages(runtime: Importer, confirm: (title:string, body:string, action:string) => boolean | Promise<boolean>) {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.accept = '.zip,.skill';
  const files = await new Promise<File[]>(resolve => {
    input.oncancel = () => resolve([]);
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
  return files.length ? confirmSkillPackages(runtime, files, confirm) : [];
}

export async function confirmSkillPackages(runtime: Importer, files: File[], confirm: (title:string, body:string, action:string) => boolean | Promise<boolean>) {
  if (!files.length || files.some(f => !(f instanceof File) || !/\.(zip|skill)$/i.test(f.name))) throw Error('请选择 .zip 或 .skill 技能包');
  if (files.length > 16) throw Error('一次最多导入 16 个技能包');
  if (!(await confirm('导入本机技能？', '技能可能包含脚本和操作指令，请仅导入可信来源。\n' +
      files.map(file => file.name).join('\n'), '导入'))) return [];
  runtime.lifetime.throwIfAborted();
  const selected = new Map(files.map(file => [crypto.randomUUID() + '/' + file.name, file]));
  selections.set(runtime, selected);
  setTimeout(() => selected.clear(), 60_000);
  return [...selected.keys()];
}

export async function importSkillPackages(runtime: Importer, paths: string[]) {
  const selected = selections.get(runtime);
  const failed: {path:string;error:string}[] = [];
  for (const path of paths) {
    try {
      const file = selected?.get(path);
      if (!file) throw Error('请重新选择要导入的文件');
      selected!.delete(path);
      if (!/\.(zip|skill)$/i.test(file.name) || file.size > 1024 * 1024) throw Error('请选择不超过 1 MiB 的 .zip 或 .skill 文件');
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      runtime.lifetime.throwIfAborted();
      await runtime.changeSkill({action:'import', archive:btoa(binary)});
    } catch (error) {
      failed.push({ path, error: error instanceof Error ? error.message : '导入失败' });
    }
  }
  return { total: paths.length, success: paths.length - failed.length, failed };
}
