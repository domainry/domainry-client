import { classifyGitActivity, type GitActivityOperation } from './git';
import { parseShellCommandSegments, parseStaticShellCommandAst } from './parse';
import type { SimpleCommand } from './types';

export type ShellActivityAction =
  | { kind: 'read'; target?: string }
  | { kind: 'search'; target?: string; query?: string }
  | { kind: 'listFiles'; target?: string }
  | { kind: 'git'; operation: GitActivityOperation }
  | { kind: 'command'; command?: string };

const SHELL_WRAPPERS = new Set(['bash', 'sh', 'zsh']);
const POWERSHELL_WRAPPERS = new Set(['powershell', 'powershell.exe', 'pwsh', 'pwsh.exe']);
const READ_COMMANDS = new Set([
  'cat',
  'bat',
  'batcat',
  'less',
  'more',
  'head',
  'tail',
  'nl',
]);
const LIST_COMMANDS = new Set([
  'ls',
  'eza',
  'exa',
  'tree',
  'du',
  'get-childitem',
  'gci',
  'dir',
]);
const SEARCH_COMMANDS = new Set([
  'rg',
  'rga',
  'ripgrep-all',
  'grep',
  'egrep',
  'fgrep',
  'ag',
  'ack',
  'pt',
  'select-string',
  'sls',
  'findstr',
  'where',
]);
const ALWAYS_FORMATTING_HELPERS = new Set([
  'wc',
  'tr',
  'cut',
  'sort',
  'uniq',
  'tee',
  'column',
  'yes',
  'echo',
  'printf',
]);
const CONTEXT_HELPERS = new Set(['pwd']);

function commandName(command: SimpleCommand): string {
  const basename = command.name.replace(/\\/g, '/').split('/').at(-1) ?? command.name;
  return basename.toLowerCase().replace(/\.(?:exe|cmd|bat)$/i, '');
}

function commandAction(command: SimpleCommand): ShellActivityAction {
  return { kind: 'command', command: command.raw };
}

function optionValue(args: string[], names: readonly string[]): string | undefined {
  const normalizedNames = names.map(name => name.toLowerCase());
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? '';
    const normalizedArg = arg.toLowerCase();
    const exactIndex = normalizedNames.indexOf(normalizedArg);
    if (exactIndex >= 0) return args[index + 1];
    const nameIndex = normalizedNames.findIndex(item => normalizedArg.startsWith(`${item}=`));
    if (nameIndex >= 0) return arg.slice((names[nameIndex]?.length ?? 0) + 1);
  }
  return undefined;
}

function positionalArgs(
  args: string[],
  optionsWithValues: ReadonlySet<string> = new Set(),
  ignoreWindowsSwitches = false,
): string[] {
  const normalizedOptionsWithValues = new Set(
    [...optionsWithValues].map(option => option.toLowerCase()),
  );
  const result: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? '';
    if (arg === '--') {
      result.push(...args.slice(index + 1));
      break;
    }
    if (normalizedOptionsWithValues.has(arg.toLowerCase())) {
      index += 1;
      continue;
    }
    if (arg.startsWith('-')) continue;
    if (ignoreWindowsSwitches && /^\/[A-Za-z?]+(?::.*)?$/.test(arg)) continue;
    result.push(arg);
  }
  return result;
}

function classifySearch(command: SimpleCommand): ShellActivityAction | undefined {
  const name = commandName(command);
  if (name === 'git' && command.args[0]?.toLowerCase() === 'grep') {
    const grepArgs = command.args.slice(1);
    const operands = positionalArgs(grepArgs, new Set(['-e']));
    const explicitQuery = optionValue(grepArgs, ['-e']);
    const [implicitQuery, ...implicitTargets] = operands;
    const targets = explicitQuery ? operands : implicitTargets;
    return {
      kind: 'search',
      ...(explicitQuery ?? implicitQuery ? { query: explicitQuery ?? implicitQuery } : {}),
      ...(targets.length > 0 ? { target: targets.join(', ') } : {}),
    };
  }
  if (name === 'fd' || name === 'fdfind') {
    const operands = positionalArgs(
      command.args,
      new Set([
        '-t',
        '--type',
        '-e',
        '--extension',
        '-E',
        '--exclude',
        '--search-path',
      ]),
    );
    const [first, second] = operands;
    if (!first) return { kind: 'listFiles' };
    const firstIsPath =
      first === '.' ||
      first === '..' ||
      first.startsWith('./') ||
      first.startsWith('../') ||
      first.includes('/') ||
      first.includes('\\');
    if (firstIsPath && !second) return { kind: 'listFiles', target: first };
    return {
      kind: 'search',
      query: first,
      ...(second ? { target: second } : {}),
    };
  }
  if (!SEARCH_COMMANDS.has(name)) return undefined;
  if (
    ['rg', 'rga', 'ripgrep-all'].includes(name) &&
    command.args.some(arg => arg === '--files')
  ) {
    const targets = positionalArgs(
      command.args,
      new Set(['-g', '--glob', '-t', '--type', '--type-add']),
    );
    return { kind: 'listFiles', ...(targets.length > 0 ? { target: targets.join(', ') } : {}) };
  }

  if (name === 'findstr') {
    const explicitQuery = command.args
      .find(arg => /^\/c:/i.test(arg))
      ?.slice(3);
    const positional = positionalArgs(command.args, new Set(), true);
    const [implicitQuery, ...implicitTargets] = positional;
    const targets = explicitQuery ? positional : implicitTargets;
    return {
      kind: 'search',
      ...(explicitQuery ?? implicitQuery ? { query: explicitQuery ?? implicitQuery } : {}),
      ...(targets.length > 0 ? { target: targets.join(', ') } : {}),
    };
  }
  if (name === 'where') {
    const recursiveIndex = command.args.findIndex(arg => arg.toLowerCase() === '/r');
    const recursiveRoot = recursiveIndex >= 0 ? command.args[recursiveIndex + 1] : undefined;
    const positional = command.args.filter(
      (arg, index) =>
        !arg.startsWith('/') &&
        index !== (recursiveIndex >= 0 ? recursiveIndex + 1 : -1),
    );
    const query = positional.at(-1);
    return {
      kind: 'search',
      ...(query ? { query } : {}),
      ...(recursiveRoot ? { target: recursiveRoot } : {}),
    };
  }

  const operands = positionalArgs(
    command.args,
    new Set([
      '-e',
      '--regexp',
      '-f',
      '--file',
      '-g',
      '--glob',
      '--include',
      '--exclude',
      '--exclude-dir',
      '-t',
      '--type',
      '--type-add',
      '-m',
      '--max-count',
      '-A',
      '-B',
      '-C',
      '--after-context',
      '--before-context',
      '--context',
      '-Path',
      '-Pattern',
    ]),
  );
  const explicitQuery = optionValue(command.args, ['-e', '--regexp', '-Pattern']);
  const explicitTarget = optionValue(command.args, ['-Path']);
  const hasPatternFile = command.args.some(arg => arg === '-f' || arg === '--file');
  const [implicitQuery, ...implicitTargets] = operands;
  const targets = explicitQuery || hasPatternFile ? operands : implicitTargets;
  const resolvedQuery = hasPatternFile ? undefined : explicitQuery ?? implicitQuery;
  return {
    kind: 'search',
    ...(resolvedQuery ? { query: resolvedQuery } : {}),
    ...(explicitTarget ?? targets.join(', ')
      ? { target: explicitTarget ?? targets.join(', ') }
      : {}),
  };
}

function classifyList(command: SimpleCommand): ShellActivityAction | undefined {
  const name = commandName(command);
  if (name === 'git' && command.args[0]?.toLowerCase() === 'ls-files') {
    const targets = positionalArgs(
      command.args.slice(1),
      new Set(['--exclude', '--exclude-from', '--pathspec-from-file']),
    );
    return { kind: 'listFiles', ...(targets[0] ? { target: targets[0] } : {}) };
  }
  if (name === 'find') {
    if (
      command.args.some(arg =>
        ['-delete', '-exec', '-execdir', '-ok', '-okdir'].includes(arg.toLowerCase()),
      )
    ) {
      return undefined;
    }
    const root = command.args.find(
      arg => !arg.startsWith('-') && arg !== '!' && arg !== '(' && arg !== ')',
    );
    const queryFlagIndex = command.args.findIndex(arg =>
      ['-name', '-iname', '-path', '-regex'].includes(arg.toLowerCase()),
    );
    const query = queryFlagIndex >= 0 ? command.args[queryFlagIndex + 1] : undefined;
    return query
      ? {
          kind: 'search',
          query,
          ...(root ? { target: root } : {}),
        }
      : { kind: 'listFiles', ...(root ? { target: root } : {}) };
  }
  if (!LIST_COMMANDS.has(name)) return undefined;
  const explicitTarget =
    name === 'get-childitem' || name === 'gci'
      ? optionValue(command.args, ['-Path', '-LiteralPath'])
      : undefined;
  const targets = positionalArgs(
    command.args,
    new Set(['-Path', '-LiteralPath', '-Filter', '-Include', '-Exclude', '-Depth']),
    name === 'dir',
  );
  const target = explicitTarget ?? targets.join(', ');
  return { kind: 'listFiles', ...(target ? { target } : {}) };
}

function classifyRead(command: SimpleCommand, receivesPipeInput: boolean): ShellActivityAction | undefined {
  const name = commandName(command);
  if (READ_COMMANDS.has(name)) {
    const optionsWithValues =
      name === 'nl'
        ? new Set(['-s', '-w', '-v', '-i', '-b'])
        : new Set([
            '-n',
            '--lines',
            '-c',
            '--bytes',
            '-q',
            '--quiet',
            '-s',
            '--silent',
            '-p',
            '-P',
            '-x',
            '-y',
            '-z',
            '-j',
            '--pattern',
            '--prompt',
            '--tabs',
            '--shift',
            '--jump-target',
            '--theme',
            '--language',
            '--style',
            '--terminal-width',
            '--line-range',
            '--map-syntax',
          ]);
    const targets = positionalArgs(
      command.args,
      optionsWithValues,
    );
    if (receivesPipeInput && targets.length === 0) return undefined;
    return targets.length === 1 ? { kind: 'read', target: targets[0] } : undefined;
  }
  if (['get-content', 'gc', 'type'].includes(name)) {
    const targets = positionalArgs(command.args, new Set(['-Path', '-LiteralPath']));
    const explicitTarget = optionValue(command.args, ['-Path', '-LiteralPath']);
    const resolvedTargets = explicitTarget ? [explicitTarget] : targets;
    return resolvedTargets.length === 1
      ? { kind: 'read', target: resolvedTargets[0] }
      : undefined;
  }
  if (name === 'sed') {
    const isInPlace = command.args.some(
      arg => arg === '-i' || arg.startsWith('-i') || arg === '--in-place' || arg.startsWith('--in-place='),
    );
    const isPrintOnly = command.args.some(arg => arg === '-n' || arg === '--quiet' || arg === '--silent');
    if (isInPlace || !isPrintOnly) return undefined;
    const targets = positionalArgs(command.args);
    const rangeIndex = targets.findIndex(target => /^\d+(?:,\d+)?p$/.test(target));
    const fileTargets =
      rangeIndex >= 0 ? targets.slice(rangeIndex + 1) : targets.filter(target => !/^\d/.test(target));
    return fileTargets.length === 1 ? { kind: 'read', target: fileTargets[0] } : undefined;
  }
  if (name === 'awk') {
    const program = command.args.find(arg => !arg.startsWith('-')) ?? '';
    if (
      !program ||
      /system\s*\(|\b(?:print|printf)\b[^}\n]*>{1,2}\s*["']/.test(program)
    ) {
      return undefined;
    }
    const targets = positionalArgs(command.args).slice(1);
    if (receivesPipeInput && targets.length === 0) return undefined;
    return targets.length === 1 ? { kind: 'read', target: targets[0] } : undefined;
  }
  if (name === 'perl') {
    const evalOptionIndex = command.args.findIndex(
      arg => arg === '-e' || /^-[A-Za-z]*e[A-Za-z]*$/.test(arg),
    );
    if (evalOptionIndex < 0) return undefined;

    const program = command.args[evalOptionIndex + 1] ?? '';
    if (
      !/\bprint\b/.test(program) ||
      /\b(?:system|exec|unlink|rename|rmdir|mkdir|chmod|chown)\b|\bopen\s*\([^,]+,\s*['"]?[+>|]/.test(
        program,
      )
    ) {
      return undefined;
    }

    const targets = command.args
      .slice(evalOptionIndex + 2)
      .filter(arg => arg !== '--' && !arg.startsWith('-'));
    if (receivesPipeInput && targets.length === 0) return undefined;
    return targets.length === 1 ? { kind: 'read', target: targets[0] } : undefined;
  }
  return undefined;
}

function dedupeConsecutive(actions: ShellActivityAction[]): ShellActivityAction[] {
  return actions.filter((action, index) => {
    const previous = actions[index - 1];
    return !previous || JSON.stringify(previous) !== JSON.stringify(action);
  });
}

interface FlattenedCommand {
  command: SimpleCommand;
  receivesPipeInput: boolean;
}

function topLevelWrapper(
  command: string,
): { kind: 'posix' | 'cmd' | 'powershell'; script: string } | undefined {
  const segments = parseShellCommandSegments(command);
  if (
    !segments ||
    segments.length !== 1 ||
    segments[0]?.commands.length !== 1 ||
    segments[0].operatorBefore
  ) {
    return undefined;
  }

  const wrapper = segments[0].commands[0];
  if (!wrapper || wrapper.redirects.length > 0 || wrapper.hasEnvAssignments) return undefined;
  const name = commandName(wrapper);
  if (SHELL_WRAPPERS.has(name)) {
    const commandIndex = wrapper.args.findIndex(arg => arg === '-c' || arg === '-lc');
    const script = commandIndex >= 0 ? wrapper.args[commandIndex + 1] : undefined;
    return script ? { kind: 'posix', script } : undefined;
  }
  if (POWERSHELL_WRAPPERS.has(name)) {
    const commandIndex = wrapper.args.findIndex(arg =>
      ['-c', '-command', '/c'].includes(arg.toLowerCase()),
    );
    const script = commandIndex >= 0 ? wrapper.args[commandIndex + 1] : undefined;
    return script ? { kind: 'powershell', script } : undefined;
  }
  if (name === 'cmd') {
    const commandIndex = wrapper.args.findIndex(arg => arg.toLowerCase() === '/c');
    const script =
      commandIndex >= 0 ? wrapper.args.slice(commandIndex + 1).join(' ') : undefined;
    return script ? { kind: 'cmd', script } : undefined;
  }
  return undefined;
}

function isMutatingXargs(command: SimpleCommand): boolean {
  const optionsWithValues = new Set(['-e', '-E', '-I', '-L', '-n', '-P', '-s']);
  let index = 0;
  while (index < command.args.length) {
    const arg = command.args[index] ?? '';
    if (arg === '--') {
      index += 1;
      break;
    }
    if (optionsWithValues.has(arg)) {
      index += 2;
      continue;
    }
    if (arg.startsWith('-')) {
      index += 1;
      continue;
    }
    break;
  }

  const nestedName = (command.args[index] ?? '')
    .replace(/\\/g, '/')
    .split('/')
    .at(-1)
    ?.toLowerCase();
  const nestedArgs = command.args.slice(index + 1);
  if (nestedName === 'perl' || nestedName === 'ruby') {
    return nestedArgs.some(arg => /^-(?:[A-Za-z]*i|[A-Za-z]*pi)[A-Za-z]*$/.test(arg));
  }
  if (nestedName === 'sed') {
    return nestedArgs.some(
      arg => arg === '-i' || arg.startsWith('-i') || arg.startsWith('--in-place'),
    );
  }
  if (nestedName === 'rg' || nestedName === 'ripgrep') {
    return nestedArgs.some(arg => arg === '--replace' || arg.startsWith('--replace='));
  }
  return false;
}

function isFormattingHelper(entry: FlattenedCommand): boolean {
  const name = commandName(entry.command);
  if (CONTEXT_HELPERS.has(name)) return true;
  if (ALWAYS_FORMATTING_HELPERS.has(name)) return true;
  if (name === 'xargs') return !isMutatingXargs(entry.command);
  if (!['head', 'tail', 'sed', 'awk', 'nl'].includes(name)) return false;

  if (name === 'sed') {
    const isInPlace = entry.command.args.some(
      arg => arg === '-i' || arg.startsWith('-i') || arg.startsWith('--in-place'),
    );
    if (isInPlace) return false;
  }
  if (name === 'awk') {
    const program = entry.command.args.find(arg => !arg.startsWith('-')) ?? '';
    if (/system\s*\(|\b(?:print|printf)\b[^}\n]*>{1,2}\s*["']/.test(program)) {
      return false;
    }
  }
  return classifyRead(entry.command, entry.receivesPipeInput) === undefined;
}

function cdTarget(command: SimpleCommand): string | undefined {
  return commandName(command) === 'cd' ? positionalArgs(command.args).at(0) : undefined;
}

function isAbsolutePath(value: string): boolean {
  return value.startsWith('/') || value.startsWith('\\\\') || /^[A-Za-z]:[\\/]/.test(value);
}

function normalizeJoinedPath(value: string): string {
  const separator = value.includes('\\') && !value.includes('/') ? '\\' : '/';
  const prefix = value.match(/^(?:[A-Za-z]:[\\/]|[\\/]{1,2})/)?.[0] ?? '';
  const parts: string[] = [];
  for (const part of value.slice(prefix.length).split(/[\\/]+/)) {
    if (!part || part === '.') continue;
    if (part === '..' && parts.length > 0 && parts.at(-1) !== '..') {
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return `${prefix}${parts.join(separator)}` || '.';
}

function resolveFromCwd(target: string | undefined, cwd: string | undefined): string | undefined {
  if (!target || !cwd || isAbsolutePath(target)) return target;
  const separator = cwd.includes('\\') && !cwd.includes('/') ? '\\' : '/';
  return normalizeJoinedPath(`${cwd}${separator}${target}`);
}

function applyCwd(action: ShellActivityAction, cwd: string | undefined): ShellActivityAction {
  if (action.kind !== 'read' && action.kind !== 'listFiles') return action;
  const target =
    action.kind === 'listFiles'
      ? resolveFromCwd(action.target, cwd) ?? cwd
      : resolveFromCwd(action.target, cwd);
  return target ? { ...action, target } : action;
}

export function classifyShellActions(command: string): ShellActivityAction[] {
  const trimmed = command.trim();
  const fallback = (): ShellActivityAction[] => [
    { kind: 'command', command: trimmed || command },
  ];
  if (!trimmed) return fallback();

  const wrapper = topLevelWrapper(trimmed);
  if (wrapper?.kind === 'posix') return classifyShellActions(wrapper.script);
  if (wrapper?.kind === 'powershell') return fallback();
  if (wrapper?.kind === 'cmd') {
    if (/%(?:[A-Za-z_][A-Za-z0-9_]*%|[A-Za-z])/.test(wrapper.script)) return fallback();
    return classifyShellActions(wrapper.script);
  }

  const ast = parseStaticShellCommandAst(trimmed);
  if (!ast) return fallback();

  let entries = ast.pipelines.flatMap(pipeline =>
    pipeline.commands.map((parsedCommand, index) => ({
      command: parsedCommand,
      receivesPipeInput: index > 0,
    })),
  );
  entries = entries.filter(entry => !isFormattingHelper(entry));

  if (entries.length > 1 && commandName(entries[0]!.command) === 'echo') {
    entries = entries.slice(1);
  }
  if (entries.length > 1) {
    entries = entries.filter(entry => commandName(entry.command) !== 'true');
  }

  const actions: ShellActivityAction[] = [];
  let cwd: string | undefined;
  for (const entry of entries) {
    const nextCwd = cdTarget(entry.command);
    if (nextCwd) {
      cwd = isAbsolutePath(nextCwd)
        ? normalizeJoinedPath(nextCwd)
        : normalizeJoinedPath(cwd ? `${cwd}/${nextCwd}` : nextCwd);
      continue;
    }

    const gitOperation = classifyGitActivity(entry.command);
    const action =
      classifySearch(entry.command) ??
      classifyList(entry.command) ??
      (gitOperation ? { kind: 'git' as const, operation: gitOperation } : undefined) ??
      classifyRead(entry.command, entry.receivesPipeInput) ??
      commandAction(entry.command);
    if (action.kind === 'command') return fallback();
    actions.push(applyCwd(action, cwd));
  }

  return actions.length > 0 ? dedupeConsecutive(actions) : fallback();
}
