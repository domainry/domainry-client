import type { SimpleCommand } from './types';

export type GitActivityOperation =
  | 'status'
  | 'diff'
  | 'history'
  | 'show'
  | 'blame'
  | 'listBranches'
  | 'createBranch'
  | 'deleteBranch'
  | 'renameBranch'
  | 'switchBranch'
  | 'createAndSwitchBranch'
  | 'stageChanges'
  | 'commit'
  | 'push'
  | 'pull'
  | 'fetch'
  | 'clone'
  | 'init'
  | 'merge'
  | 'rebase'
  | 'cherryPick'
  | 'revert'
  | 'restore'
  | 'reset'
  | 'clean'
  | 'removeFiles'
  | 'moveFiles'
  | 'stashSave'
  | 'stashList'
  | 'stashRestore'
  | 'stashDelete'
  | 'tagList'
  | 'tagCreate'
  | 'tagDelete'
  | 'remoteList'
  | 'remoteAdd'
  | 'remoteRemove'
  | 'remoteUpdate'
  | 'worktreeList'
  | 'worktreeAdd'
  | 'worktreeRemove'
  | 'worktreeUpdate'
  | 'submoduleList'
  | 'submoduleAdd'
  | 'submoduleUpdate'
  | 'submoduleConfigure'
  | 'configView'
  | 'configUpdate'
  | 'bisect'
  | 'archive'
  | 'repositoryInfo'
  | 'maintenance';

const GLOBAL_OPTIONS_WITH_VALUES = new Set([
  '-C',
  '-c',
  '--exec-path',
  '--git-dir',
  '--work-tree',
  '--namespace',
  '--super-prefix',
  '--config-env',
]);

function commandName(command: SimpleCommand): string {
  return (command.name.replace(/\\/g, '/').split('/').at(-1) ?? command.name)
    .toLowerCase()
    .replace(/\.(?:exe|cmd|bat)$/i, '');
}

function gitInvocation(command: SimpleCommand): { subcommand: string; args: string[] } | undefined {
  if (commandName(command) !== 'git') return undefined;

  for (let index = 0; index < command.args.length; index += 1) {
    const arg = command.args[index] ?? '';
    if (GLOBAL_OPTIONS_WITH_VALUES.has(arg)) {
      index += 1;
      continue;
    }
    if ([...GLOBAL_OPTIONS_WITH_VALUES].some(option => arg.startsWith(`${option}=`))) {
      continue;
    }
    if (arg.startsWith('-')) continue;
    return { subcommand: arg.toLowerCase(), args: command.args.slice(index + 1) };
  }
  return undefined;
}

function hasOption(args: string[], options: readonly string[]): boolean {
  return args.some(arg =>
    options.some(option => arg === option || arg.startsWith(`${option}=`)),
  );
}

function positionalArgs(args: string[], optionsWithValues: ReadonlySet<string> = new Set()): string[] {
  const result: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? '';
    if (arg === '--') {
      result.push(...args.slice(index + 1));
      break;
    }
    if (optionsWithValues.has(arg)) {
      index += 1;
      continue;
    }
    if (arg.startsWith('-')) continue;
    result.push(arg);
  }
  return result;
}

function classifyBranch(args: string[]): GitActivityOperation {
  if (hasOption(args, ['-d', '-D', '--delete'])) return 'deleteBranch';
  if (hasOption(args, ['-m', '-M', '--move'])) return 'renameBranch';
  if (hasOption(args, ['-c', '-C', '--copy'])) return 'createBranch';
  if (
    hasOption(args, [
      '-a',
      '-r',
      '--all',
      '--remotes',
      '--list',
      '--show-current',
      '--contains',
      '--no-contains',
      '--merged',
      '--no-merged',
      '--points-at',
    ])
  ) {
    return 'listBranches';
  }
  return positionalArgs(args, new Set(['--format', '--sort', '--contains', '--no-contains', '--points-at']))
    .length > 0
    ? 'createBranch'
    : 'listBranches';
}

function classifyCheckout(subcommand: string, args: string[]): GitActivityOperation {
  if (hasOption(args, ['-b', '-B', '-c', '-C', '--create', '--force-create'])) {
    return 'createAndSwitchBranch';
  }
  if (subcommand === 'checkout' && args.includes('--')) return 'restore';
  return 'switchBranch';
}

function classifyStash(args: string[]): GitActivityOperation {
  const action = (args.find(arg => !arg.startsWith('-')) ?? 'push').toLowerCase();
  if (action === 'list' || action === 'show') return 'stashList';
  if (action === 'apply' || action === 'pop' || action === 'branch') return 'stashRestore';
  if (action === 'drop' || action === 'clear') return 'stashDelete';
  return 'stashSave';
}

function classifyTag(args: string[]): GitActivityOperation {
  if (hasOption(args, ['-d', '--delete'])) return 'tagDelete';
  if (
    hasOption(args, [
      '-l',
      '--list',
      '--contains',
      '--no-contains',
      '--merged',
      '--no-merged',
      '--points-at',
    ])
  ) {
    return 'tagList';
  }
  const targets = positionalArgs(args, new Set(['-m', '-F', '-u', '--message', '--file', '--local-user', '--format', '--sort']));
  return targets.length > 0 ? 'tagCreate' : 'tagList';
}

function classifyRemote(args: string[]): GitActivityOperation | undefined {
  const action = (args.find(arg => !arg.startsWith('-')) ?? 'list').toLowerCase();
  if (action === 'list' || action === 'show' || action === 'get-url') return 'remoteList';
  if (action === 'add') return 'remoteAdd';
  if (action === 'remove' || action === 'rm') return 'remoteRemove';
  if (['rename', 'set-head', 'set-branches', 'set-url', 'update', 'prune'].includes(action)) {
    return 'remoteUpdate';
  }
  return undefined;
}

function classifyWorktree(args: string[]): GitActivityOperation | undefined {
  const action = (args.find(arg => !arg.startsWith('-')) ?? 'list').toLowerCase();
  if (action === 'list') return 'worktreeList';
  if (action === 'add') return 'worktreeAdd';
  if (action === 'remove' || action === 'prune') return 'worktreeRemove';
  if (['move', 'lock', 'unlock', 'repair'].includes(action)) return 'worktreeUpdate';
  return undefined;
}

function classifySubmodule(args: string[]): GitActivityOperation | undefined {
  const action = (args.find(arg => !arg.startsWith('-')) ?? 'status').toLowerCase();
  if (action === 'status' || action === 'summary') return 'submoduleList';
  if (action === 'add') return 'submoduleAdd';
  if (action === 'update') return 'submoduleUpdate';
  if (['init', 'deinit', 'sync', 'absorbgitdirs', 'foreach', 'set-branch', 'set-url'].includes(action)) {
    return 'submoduleConfigure';
  }
  return undefined;
}

function classifyConfig(args: string[]): GitActivityOperation {
  const action = args.find(arg => !arg.startsWith('-'))?.toLowerCase();
  if (['get', 'get-all', 'get-regexp', 'get-urlmatch', 'list'].includes(action ?? '')) {
    return 'configView';
  }
  if (
    ['set', 'unset', 'rename-section', 'remove-section'].includes(action ?? '')
  ) {
    return 'configUpdate';
  }
  if (
    hasOption(args, [
      '--add',
      '--replace-all',
      '--unset',
      '--unset-all',
      '--rename-section',
      '--remove-section',
    ])
  ) {
    return 'configUpdate';
  }
  const targets = positionalArgs(
    args,
    new Set(['--file', '--blob', '--type', '--default', '--comment']),
  );
  return targets.length >= 2 ? 'configUpdate' : 'configView';
}

/** Map only well-known Git subcommands; unknown extensions deliberately fall back. */
export function classifyGitActivity(command: SimpleCommand): GitActivityOperation | undefined {
  const invocation = gitInvocation(command);
  if (!invocation) return undefined;
  const { subcommand, args } = invocation;

  if (subcommand === 'status') return 'status';
  if (['diff', 'difftool', 'diff-index', 'diff-tree', 'diff-files'].includes(subcommand)) return 'diff';
  if (['log', 'reflog', 'shortlog'].includes(subcommand)) return 'history';
  if (['show', 'show-branch'].includes(subcommand)) return 'show';
  if (['blame', 'annotate'].includes(subcommand)) return 'blame';
  if (subcommand === 'branch') return classifyBranch(args);
  if (subcommand === 'checkout' || subcommand === 'switch') return classifyCheckout(subcommand, args);
  if (subcommand === 'add') return 'stageChanges';
  if (subcommand === 'commit') return 'commit';
  if (subcommand === 'push') return 'push';
  if (subcommand === 'pull') return 'pull';
  if (subcommand === 'fetch') return 'fetch';
  if (subcommand === 'clone') return 'clone';
  if (subcommand === 'init') return 'init';
  if (subcommand === 'merge') return 'merge';
  if (subcommand === 'rebase') return 'rebase';
  if (subcommand === 'cherry-pick') return 'cherryPick';
  if (subcommand === 'revert') return 'revert';
  if (subcommand === 'restore') return 'restore';
  if (subcommand === 'reset') return 'reset';
  if (subcommand === 'clean') return 'clean';
  if (subcommand === 'rm') return 'removeFiles';
  if (subcommand === 'mv') return 'moveFiles';
  if (subcommand === 'stash') return classifyStash(args);
  if (subcommand === 'tag') return classifyTag(args);
  if (subcommand === 'remote') return classifyRemote(args);
  if (subcommand === 'worktree') return classifyWorktree(args);
  if (subcommand === 'submodule') return classifySubmodule(args);
  if (subcommand === 'config') return classifyConfig(args);
  if (subcommand === 'bisect') return 'bisect';
  if (subcommand === 'archive' || subcommand === 'bundle') return 'archive';
  if (
    [
      'describe',
      'rev-parse',
      'name-rev',
      'merge-base',
      'cat-file',
      'verify-commit',
      'verify-tag',
      'count-objects',
    ].includes(subcommand)
  ) {
    return 'repositoryInfo';
  }
  if (subcommand === 'fsck') return 'repositoryInfo';
  if (['gc', 'maintenance', 'prune', 'repack'].includes(subcommand)) {
    return 'maintenance';
  }
  return undefined;
}
