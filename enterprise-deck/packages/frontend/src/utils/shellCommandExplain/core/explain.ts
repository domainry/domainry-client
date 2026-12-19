import type { PipelineCommand, ShellCommandExplanationDescriptor, ShellCommandExplanationKey, ShellCommandExplanationStep, SimpleCommand } from './types';
import { parseShellList, parseShellPipeline, type ShellListSegment } from './parse';

const PACKAGE_MANAGERS = new Set(['npm', 'pnpm', 'yarn', 'bun']);
const SEARCH_COMMANDS = new Set(['grep', 'rg']);
const INTERPRETER_COMMANDS = new Set(['python', 'python3', 'py', 'node', 'ruby', 'perl', 'php']);
const DOCKER_COMMANDS = new Set(['docker']);
const KUBERNETES_COMMANDS = new Set(['kubectl']);
const NODE_RUNNER_COMMANDS = new Set(['npx', 'corepack']);
const VERSION_CONTROL_PLATFORM_COMMANDS = new Set(['gh']);
const DATABASE_COMMANDS = new Set(['psql', 'mysql', 'sqlite3']);
const GENERIC_DEV_CLI_COMMANDS = new Set([
  'go',
  'dotnet',
  'flutter',
  'xcodebuild',
  'gradlew.bat',
  'langsmith',
  'railway',
  'adb',
]);
const POWERSHELL_COMMANDS = new Set([
  'get-childitem',
  'get-content',
  'get-item',
  'get-process',
  'get-wmiobject',
  'set-content',
  'new-item',
  'remove-item',
  'start-process',
  'stop-process',
  'test-path',
  'select-string',
  'compress-archive',
  'start-sleep',
]);
const ARCHIVE_EXTENSIONS = ['.tar.gz', '.tgz', '.zip', '.tar'];
function descriptor(
  key: ShellCommandExplanationKey,
  values: Record<string, string | number>,
  confidence: number,
  fallbackCommand: string,
  steps?: ShellCommandExplanationStep[],
): ShellCommandExplanationDescriptor {
  return { key, values, confidence, fallbackCommand, ...(steps ? { steps } : {}) };
}

function generic(command: string): ShellCommandExplanationDescriptor {
  return descriptor('generic.runCommand', { command }, 0.2, command);
}

function explainMultiLineScript(command: string): ShellCommandExplanationDescriptor {
  return descriptor('generic.runMultiLineScript', {}, 0.38, command);
}

function nonOptionArgs(args: string[]): string[] {
  return args.filter((arg) => !arg.startsWith('-'));
}

function joinTargets(targets: string[]): string {
  return targets.join(', ');
}

function firstNonOptionArg(args: string[]): string | undefined {
  return args.find((arg) => !arg.startsWith('-'));
}

function hasOption(args: string[], option: string): boolean {
  return args.some((arg) => arg === option || (arg.startsWith('-') && !arg.startsWith('--') && arg.includes(option.replace(/^-+/, ''))));
}

function getOptionValue(args: string[], option: string): string | undefined {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === option) return args[index + 1];
    if (arg?.startsWith(`${option}=`)) return arg.slice(option.length + 1);
  }
  return undefined;
}

function explainWindowsCommand(command: SimpleCommand, originalCommand: string): ShellCommandExplanationDescriptor | undefined {
  const lowerName = command.name.toLowerCase();
  if (lowerName === 'dir') {
    return descriptor('windows.listDirectory', { target: nonOptionArgs(command.args).join(', ') || '.' }, 0.72, originalCommand);
  }
  if (lowerName === 'type') {
    return descriptor('windows.printFile', { target: nonOptionArgs(command.args).join(', ') }, 0.72, originalCommand);
  }
  if (lowerName === 'del' || lowerName === 'rmdir') {
    return descriptor('windows.delete', { target: nonOptionArgs(command.args).join(', ') }, 0.7, originalCommand);
  }
  if (lowerName === 'where') {
    return descriptor('windows.where', { target: nonOptionArgs(command.args).join(', ') }, 0.72, originalCommand);
  }
  if (lowerName === 'cmd' || lowerName === 'powershell' || lowerName === 'pwsh') {
    return descriptor('windows.command', { command: command.name }, 0.58, originalCommand);
  }
  if (POWERSHELL_COMMANDS.has(lowerName)) {
    return descriptor('windows.powershell', { command: command.name }, 0.72, originalCommand);
  }
  return undefined;
}

function explainDevCli(command: SimpleCommand, originalCommand: string): ShellCommandExplanationDescriptor | undefined {
  if (INTERPRETER_COMMANDS.has(command.name)) {
    return descriptor('devCli.interpreter', { command: command.name }, 0.62, originalCommand);
  }
  if (DOCKER_COMMANDS.has(command.name)) {
    if (command.args[0] === 'rm') return descriptor('devCli.dockerRemove', {}, 0.86, originalCommand);
    if (command.args[0] === 'system' && command.args[1] === 'prune') return descriptor('devCli.dockerPrune', {}, 0.86, originalCommand);
    return descriptor('devCli.docker', {}, 0.66, originalCommand);
  }
  if (KUBERNETES_COMMANDS.has(command.name)) {
    return descriptor('devCli.kubernetes', {}, 0.66, originalCommand);
  }
  if (NODE_RUNNER_COMMANDS.has(command.name)) {
    return descriptor('devCli.nodeRunner', { command: command.name }, 0.62, originalCommand);
  }
  if (VERSION_CONTROL_PLATFORM_COMMANDS.has(command.name)) {
    return descriptor('devCli.versionControlPlatform', { command: command.name }, 0.62, originalCommand);
  }
  if (DATABASE_COMMANDS.has(command.name)) {
    return descriptor('devCli.database', { command: command.name }, 0.62, originalCommand);
  }
  if (GENERIC_DEV_CLI_COMMANDS.has(command.name)) {
    return descriptor('devCli.run', { command: command.name }, 0.55, originalCommand);
  }
  return undefined;
}

function explainVerdentManager(command: SimpleCommand, originalCommand: string): ShellCommandExplanationDescriptor | undefined {
  if (command.name !== 'verdent-manager') return undefined;
  const [resource, action] = command.args;
  const resourceAction = [resource, action].filter(Boolean).join(' ');

  if (resource === 'project' && action === 'list') {
    return descriptor('verdentManager.projectList', {}, 0.94, originalCommand);
  }
  if (resource === 'workspace' && action === 'list') {
    return descriptor('verdentManager.workspaceList', {}, 0.9, originalCommand);
  }
  if (resource === 'task') {
    if (action === 'create') {
      const name = getOptionValue(command.args, '--name') ?? '';
      return descriptor('verdentManager.taskCreate', { name }, 0.92, originalCommand);
    }
    if (action === 'list' || action === 'recent' || action === 'children') {
      return descriptor('verdentManager.taskList', { action }, 0.88, originalCommand);
    }
    if (action === 'get') {
      const taskId = getOptionValue(command.args, '--task-id') ?? firstNonOptionArg(command.args.slice(2)) ?? '';
      return descriptor('verdentManager.taskGet', { taskId }, 0.88, originalCommand);
    }
    if (action === 'stop') {
      const taskId = getOptionValue(command.args, '--task-id') ?? firstNonOptionArg(command.args.slice(2)) ?? '';
      return descriptor('verdentManager.taskStop', { taskId }, 0.88, originalCommand);
    }
  }
  if (resource === 'message') {
    if (action === 'send') {
      return descriptor('verdentManager.messageSend', {}, 0.88, originalCommand);
    }
    if (action === 'control') {
      const taskId = getOptionValue(command.args, '--task-id') ?? '';
      const controlAction = getOptionValue(command.args, '--action') ?? '';
      return descriptor('verdentManager.messageControl', { taskId, action: controlAction }, 0.84, originalCommand);
    }
  }

  return descriptor('verdentManager.resourceAction', { resourceAction: resourceAction || command.args.join(' ') }, 0.58, originalCommand);
}


function normalizePackageManagerArgs(args: string[]): string[] {
  const normalized: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? '';
    if (arg === '--') {
      normalized.push(...args.slice(index + 1));
      break;
    }
    if (arg === '--filter' || arg === '--dir' || arg === '-C' || arg === '--workspace-root') {
      index += 1;
      continue;
    }
    if (arg.startsWith('--filter=') || arg.startsWith('--dir=')) {
      continue;
    }
    if (arg.startsWith('-')) {
      continue;
    }
    normalized.push(arg);
  }
  return normalized;
}

function firstPackageArg(args: string[]): string {
  return firstNonOptionArg(args) ?? 'dependencies';
}

function explainPackageManager(command: SimpleCommand, originalCommand: string): ShellCommandExplanationDescriptor | undefined {
  if (!PACKAGE_MANAGERS.has(command.name)) return undefined;
  const normalizedArgs = normalizePackageManagerArgs(command.args);
  const [subcommand, maybeScript] = normalizedArgs;
  const packageArgs = normalizedArgs.slice(1);

  if (!subcommand || subcommand === 'install' || subcommand === 'i') {
    return descriptor('packageManager.install', { manager: command.name }, 0.92, originalCommand);
  }
  if (subcommand === 'add') {
    return descriptor('packageManager.addPackage', { manager: command.name, packageName: firstPackageArg(packageArgs) }, 0.9, originalCommand);
  }
  if (subcommand === 'remove' || subcommand === 'uninstall' || subcommand === 'rm') {
    return descriptor('packageManager.removePackage', { manager: command.name, packageName: firstPackageArg(packageArgs) }, 0.9, originalCommand);
  }
  if (subcommand === 'update' || subcommand === 'upgrade') {
    return descriptor('packageManager.updateDependencies', { manager: command.name }, 0.86, originalCommand);
  }
  if (subcommand === 'why') {
    return descriptor('packageManager.checkWhy', { manager: command.name, packageName: firstPackageArg(packageArgs) }, 0.86, originalCommand);
  }
  if (subcommand === 'list' || subcommand === 'ls') {
    return descriptor('packageManager.listPackages', { manager: command.name }, 0.82, originalCommand);
  }
  if (subcommand === 'outdated') {
    return descriptor('packageManager.outdated', { manager: command.name }, 0.86, originalCommand);
  }
  if (subcommand === 'test') {
    return descriptor('packageManager.test', { manager: command.name }, 0.92, originalCommand);
  }
  if (subcommand === 'run' && maybeScript) {
    return descriptor('packageManager.runScript', { manager: command.name, script: maybeScript }, 0.95, originalCommand);
  }
  if ((subcommand === 'exec' || subcommand === 'dlx') && maybeScript) {
    return descriptor('packageManager.exec', { manager: command.name, command: maybeScript }, 0.82, originalCommand);
  }
  if (['build', 'dev', 'start', 'lint', 'typecheck'].includes(subcommand)) {
    return descriptor('packageManager.runScript', { manager: command.name, script: subcommand }, 0.88, originalCommand);
  }

  return descriptor('command.runWithArgs', { command: command.name }, 0.5, originalCommand);
}

function explainGit(command: SimpleCommand, originalCommand: string): ShellCommandExplanationDescriptor | undefined {
  if (command.name !== 'git') return undefined;
  const [subcommand] = command.args;
  const target = command.args.slice(1).join(' ');

  if (subcommand === 'status') return descriptor('git.status', {}, 0.96, originalCommand);
  if (subcommand === 'diff') return descriptor('git.diff', { target }, 0.92, originalCommand);
  if (subcommand === 'log') return descriptor('git.log', {}, 0.92, originalCommand);
  if (subcommand === 'show') return descriptor('git.show', { target }, 0.9, originalCommand);
  if (subcommand === 'branch') return descriptor('git.branch', { target }, 0.88, originalCommand);
  if (subcommand === 'checkout' || subcommand === 'switch') return descriptor('git.checkout', { target }, 0.88, originalCommand);
  if (subcommand === 'reset') return descriptor('git.reset', {}, 0.9, originalCommand);
  if (subcommand === 'restore') return descriptor('git.restore', {}, 0.9, originalCommand);
  if (subcommand === 'clean') return descriptor('git.clean', {}, 0.9, originalCommand);
  if (subcommand === 'push') return descriptor('git.push', {}, 0.9, originalCommand);
  if (subcommand === 'pull') return descriptor('git.pull', {}, 0.9, originalCommand);
  if (subcommand === 'fetch') return descriptor('git.fetch', {}, 0.9, originalCommand);
  if (subcommand === 'rebase') return descriptor('git.rebase', {}, 0.88, originalCommand);
  if (subcommand === 'merge') return descriptor('git.merge', {}, 0.88, originalCommand);
  if (subcommand === 'cherry-pick') return descriptor('git.cherryPick', {}, 0.88, originalCommand);
  if (subcommand === 'add') return descriptor('git.add', { target }, 0.9, originalCommand);
  if (subcommand === 'commit') return descriptor('git.commit', {}, 0.88, originalCommand);

  return descriptor('command.runWithArgs', { command: 'git' }, 0.5, originalCommand);
}

function filesystemTargetForSentence(target: string): string {
  return target && target !== '.' ? target : 'the current directory';
}

function explainFilesystem(command: SimpleCommand, originalCommand: string): ShellCommandExplanationDescriptor | undefined {
  const targets = nonOptionArgs(command.args);
  const target = joinTargets(targets);

  if (command.name === 'pwd') return descriptor('filesystem.printWorkingDirectory', {}, 0.98, originalCommand);
  if (command.name === 'ls') {
    const values = { target: filesystemTargetForSentence(target) };
    const includesHiddenFiles = hasOption(command.args, '-a') || hasOption(command.args, '-A') || command.args.includes('--all') || command.args.includes('--almost-all');
    const includesDetails = hasOption(command.args, '-l');
    if (includesHiddenFiles && includesDetails) return descriptor('filesystem.listHiddenDetailed', values, 0.94, originalCommand);
    if (includesHiddenFiles) return descriptor('filesystem.listHidden', values, 0.92, originalCommand);
    if (includesDetails) return descriptor('filesystem.listDetailed', values, 0.92, originalCommand);
    return descriptor('filesystem.list', values, 0.9, originalCommand);
  }
  if (command.name === 'cd') return descriptor('filesystem.changeDirectory', { target: target || '~' }, 0.9, originalCommand);
  if (command.name === 'cat') return descriptor('filesystem.readFile', { target }, 0.86, originalCommand);
  if (command.name === 'mkdir') return descriptor('filesystem.createDirectory', { target }, 0.88, originalCommand);
  if (command.name === 'touch') return descriptor('filesystem.touch', { target }, 0.88, originalCommand);
  if (command.name === 'rm') return descriptor('filesystem.remove', { target }, 0.86, originalCommand);
  if (command.name === 'cp') return descriptor('filesystem.copy', { target }, 0.78, originalCommand);
  if (command.name === 'mv') return descriptor('filesystem.move', { target }, 0.78, originalCommand);
  if (command.name === 'kill' || command.name === 'pkill') return descriptor('process.terminate', { command: command.name }, 0.84, originalCommand);

  return undefined;
}

function searchTargetArgs(args: string[]): string[] {
  const targets: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? '';
    if (arg === '--') {
      targets.push(...args.slice(index + 1));
      break;
    }
    if (arg === '-e' || arg === '-f' || arg === '--regexp' || arg === '--file') {
      index += 1;
      continue;
    }
    if (arg.startsWith('--regexp=') || arg.startsWith('--file=')) continue;
    if (arg.startsWith('-')) continue;
    targets.push(arg);
  }
  return targets;
}

function explainSearch(command: SimpleCommand, originalCommand: string): ShellCommandExplanationDescriptor | undefined {
  if (SEARCH_COMMANDS.has(command.name)) {
    if (command.name === 'rg' && command.args.includes('--files')) {
      return descriptor('search.listProjectFiles', {}, 0.94, originalCommand);
    }

    const [pattern = '', ...targets] = searchTargetArgs(command.args);
    const target = targets.join(', ');
    if (target) return descriptor('search.grepInTarget', { target, pattern }, 0.84, originalCommand);
    return descriptor('search.grep', { pattern }, 0.82, originalCommand);
  }

  if (command.name === 'find') {
    const root = command.args[0] && !command.args[0].startsWith('-') ? command.args[0] : '.';
    const pattern = getOptionValue(command.args, '-name') ?? getOptionValue(command.args, '--name') ?? '';
    if (pattern) return descriptor('search.findByName', { root, pattern }, 0.86, originalCommand);
    return descriptor('search.listFiles', { root }, 0.72, originalCommand);
  }

  if (command.name === 'wc' && hasOption(command.args, '-l')) {
    const target = nonOptionArgs(command.args).join(', ');
    return descriptor('search.countLines', { target }, 0.82, originalCommand);
  }

  if (command.name === 'head') {
    const target = nonOptionArgs(command.args).join(', ') || 'output';
    return descriptor('search.showFileStart', { target }, 0.78, originalCommand);
  }

  if (command.name === 'tail') {
    const target = nonOptionArgs(command.args).join(', ') || 'output';
    return descriptor('search.showFileEnd', { target }, 0.78, originalCommand);
  }

  return undefined;
}

function hasCurlDownloadOutput(args: string[]): boolean {
  return args.some((arg) => arg === '-O' || arg === '--remote-name' || arg === '-o' || arg === '--output' || arg.startsWith('-o') || arg.startsWith('--output='));
}

function isCurlHeaderRequest(args: string[]): boolean {
  return args.some((arg) => arg === '-I' || arg === '--head');
}

function isCurlSendRequest(args: string[]): boolean {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? '';
    const nextArg = args[index + 1] ?? '';
    if ((arg === '-X' || arg === '--request') && nextArg.toUpperCase() !== 'GET' && nextArg.toUpperCase() !== 'HEAD') return true;
    if (arg.startsWith('-X') && arg.length > 2 && arg.slice(2).toUpperCase() !== 'GET' && arg.slice(2).toUpperCase() !== 'HEAD') return true;
    if (arg.startsWith('--request=') && arg.slice('--request='.length).toUpperCase() !== 'GET' && arg.slice('--request='.length).toUpperCase() !== 'HEAD') return true;
    if (arg === '-d' || arg === '--data' || arg.startsWith('-d') || arg.startsWith('--data')) return true;
  }
  return false;
}

function explainNetwork(command: SimpleCommand, originalCommand: string): ShellCommandExplanationDescriptor | undefined {
  if (command.name !== 'curl' && command.name !== 'wget') return undefined;
  const url = command.args.find((arg) => /^https?:\/\//.test(arg)) ?? firstNonOptionArg(command.args) ?? '';
  if (command.name === 'wget' || hasCurlDownloadOutput(command.args)) {
    return descriptor('network.download', { url }, 0.72, originalCommand);
  }
  if (command.name === 'curl' && isCurlHeaderRequest(command.args)) {
    return descriptor('network.fetchHeaders', { url }, 0.78, originalCommand);
  }
  if (command.name === 'curl' && isCurlSendRequest(command.args)) {
    return descriptor('network.sendRequest', { url }, 0.78, originalCommand);
  }
  return descriptor('network.request', { url }, 0.62, originalCommand);
}

function isTarExtract(args: string[]): boolean {
  return args.some((arg) => {
    if (arg.startsWith('--')) return false;
    return /^-?[A-Za-z]*x[A-Za-z]*$/.test(arg);
  });
}

function explainArchive(command: SimpleCommand, originalCommand: string): ShellCommandExplanationDescriptor | undefined {
  if (command.name === 'unzip') {
    return descriptor('archive.extract', { target: firstNonOptionArg(command.args) ?? '' }, 0.82, originalCommand);
  }
  if (command.name !== 'tar' && command.name !== 'zip') return undefined;

  const target = command.args.find((arg) => ARCHIVE_EXTENSIONS.some((extension) => arg.endsWith(extension))) ?? firstNonOptionArg(command.args) ?? '';
  if (command.name === 'tar' && isTarExtract(command.args)) {
    return descriptor('archive.extract', { target }, 0.82, originalCommand);
  }
  return descriptor('archive.compress', { target }, 0.72, originalCommand);
}

function explainSimpleCommand(command: SimpleCommand, originalCommand: string): ShellCommandExplanationDescriptor {
  return (
    explainWindowsCommand(command, originalCommand) ??
    explainVerdentManager(command, originalCommand) ??
    explainPackageManager(command, originalCommand) ??
    explainGit(command, originalCommand) ??
    explainFilesystem(command, originalCommand) ??
    explainSearch(command, originalCommand) ??
    explainNetwork(command, originalCommand) ??
    explainArchive(command, originalCommand) ??
    explainDevCli(command, originalCommand) ??
    descriptor('command.runWithArgs', { command: command.name }, 0.45, originalCommand)
  );
}

function explainSteps(steps: ShellCommandExplanationStep[], originalCommand: string): ShellCommandExplanationDescriptor | undefined {
  if (steps.length <= 1) return undefined;

  const confidence = Math.min(
    0.82,
    Math.max(0.45, steps.reduce((sum, step) => sum + step.explanation.confidence, 0) / steps.length),
  );

  return descriptor('chain.sequence', { commandCount: steps.length }, confidence, originalCommand, steps);
}

function explainCommandSequence(segments: ShellListSegment[], originalCommand: string): ShellCommandExplanationDescriptor | undefined {
  const steps = segments
    .filter((segment): segment is ShellListSegment & { command: SimpleCommand } => Boolean(segment.command))
    .map((segment): ShellCommandExplanationStep => ({
      ...(segment.operatorBefore ? { operatorBefore: segment.operatorBefore } : {}),
      explanation: explainSimpleCommand(segment.command, segment.raw),
    }));

  return explainSteps(steps, originalCommand);
}

function explainPipelineSequence(pipeline: PipelineCommand): ShellCommandExplanationDescriptor | undefined {
  const steps = pipeline.commands.map((command, index): ShellCommandExplanationStep => ({
    ...(index > 0 ? { operatorBefore: '|' } : {}),
    explanation: explainSimpleCommand(command, command.raw),
  }));

  return explainSteps(steps, pipeline.raw);
}

function explainPipelineCombination(pipeline: PipelineCommand): ShellCommandExplanationDescriptor | undefined {
  const [first, second, third] = pipeline.commands;
  if (!first || !second) return undefined;

  if (first.name === 'cat' && SEARCH_COMMANDS.has(second.name) && third?.name === 'wc' && hasOption(third.args, '-l')) {
    return descriptor(
      'pipeline.catGrepCountLines',
      { file: first.args[0] ?? '', pattern: firstNonOptionArg(second.args) ?? '' },
      0.92,
      pipeline.raw,
    );
  }

  if (first.name === 'find' && second.name === 'xargs') {
    const root = first.args[0] && !first.args[0].startsWith('-') ? first.args[0] : '.';
    const pattern = getOptionValue(first.args, '-name') ?? getOptionValue(first.args, '--name') ?? '';
    const targetCommand = second.args.join(' ') || 'the next command';
    return descriptor('pipeline.findXargs', { root, pattern, targetCommand }, 0.84, pipeline.raw);
  }

  return undefined;
}

export function explainShellCommand(command: string): ShellCommandExplanationDescriptor {
  const trimmed = command.trim();
  if (!trimmed) return generic(command);
  if (/[\r\n]/.test(trimmed)) return explainMultiLineScript(trimmed);

  const pipeline = parseShellPipeline(trimmed);
  if (pipeline) {
    const pipelineCombination = explainPipelineCombination(pipeline);
    if (pipelineCombination) return pipelineCombination;

    if (pipeline.commands.length > 1) {
      const pipelineSequence = explainPipelineSequence(pipeline);
      if (pipelineSequence) return pipelineSequence;

      return descriptor(
        'pipeline.generic',
        {
          firstCommand: pipeline.commands[0]?.name ?? '',
          commandCount: pipeline.commands.length,
        },
        0.55,
        trimmed,
      );
    }

    const firstCommand = pipeline.commands[0];
    if (firstCommand) return explainSimpleCommand(firstCommand, trimmed);
  }

  const listSegments = parseShellList(trimmed).filter((segment) => segment.command);
  if (listSegments.length === 0) return generic(trimmed);

  const sequenceExplanation = explainCommandSequence(listSegments, trimmed);
  if (sequenceExplanation) return sequenceExplanation;

  return descriptor('generic.runMultipleCommands', { commandCount: listSegments.length }, 0.42, trimmed);
}

const ACTIVITY_SETUP_KEYS = new Set<ShellCommandExplanationKey>([
  'filesystem.changeDirectory',
  'filesystem.printWorkingDirectory',
]);

export function explainShellCommandActivity(command: string): ShellCommandExplanationDescriptor {
  const explanation = explainShellCommand(command);
  if (!explanation.steps?.length) {
    return explanation;
  }

  const activitySteps = explanation.steps.filter(
    step => !ACTIVITY_SETUP_KEYS.has(step.explanation.key),
  );
  if (activitySteps.length === 0) {
    return explanation;
  }
  if (activitySteps.length === 1) {
    return activitySteps[0].explanation;
  }

  return {
    ...explanation,
    values: { commandCount: activitySteps.length },
    steps: activitySteps,
  };
}
