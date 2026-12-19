import { tokenizeShellCommand, tokenizeShellCommandDetailed } from './tokenize';
import type { PipelineCommand, ShellCommandAst, SimpleCommand } from './types';

const LIST_OPERATORS = new Set(['&&', '||', ';', '&']);
const REDIRECT_OPERATORS = new Set([
  '>',
  '>>',
  '<',
  '1>',
  '1>>',
  '2>',
  '2>>',
  '2>&1',
  '&>',
]);

function hasUnsafeSemanticRedirect(command: SimpleCommand): boolean {
  return command.redirects.some(
    redirect =>
      !(
        (redirect.operator === '2>' || redirect.operator === '2>>') &&
        redirect.target === '/dev/null'
      ),
  );
}

function stripEnvAssignments(tokens: string[]): string[] {
  let firstCommandIndex = 0;
  while (firstCommandIndex < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=.*/.test(tokens[firstCommandIndex] ?? '')) {
    firstCommandIndex += 1;
  }
  return tokens.slice(firstCommandIndex);
}

function stripWindowsDrivePrefix(tokens: string[]): string[] {
  const [first, second, ...rest] = tokens;
  if (first && /^[A-Za-z]:$/.test(first) && second) {
    return [second, ...rest];
  }
  return tokens;
}

function parseSimpleCommandFromTokens(tokens: string[], raw: string): SimpleCommand | undefined {
  const commandTokens: string[] = [];
  const redirects: SimpleCommand['redirects'] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? '';
    if (REDIRECT_OPERATORS.has(token)) {
      const consumesTarget = token !== '2>&1';
      redirects.push({
        operator: token,
        ...(consumesTarget && tokens[index + 1] ? { target: tokens[index + 1] } : {}),
      });
      if (consumesTarget) index += 1;
      continue;
    }
    commandTokens.push(token);
  }

  const strippedAssignments = stripEnvAssignments(commandTokens);
  const withoutAssignments = stripWindowsDrivePrefix(strippedAssignments);
  const name = withoutAssignments[0];
  if (!name) return undefined;
  return {
    name,
    args: withoutAssignments.slice(1),
    raw,
    redirects,
    hasEnvAssignments: strippedAssignments.length !== commandTokens.length,
  };
}

function splitByPipe(tokens: string[]): string[][] {
  const groups: string[][] = [[]];
  for (const token of tokens) {
    if (token === '|') {
      groups.push([]);
      continue;
    }
    groups[groups.length - 1]?.push(token);
  }
  return groups;
}

function parsePipelineTokens(tokens: string[], raw: string): PipelineCommand | undefined {
  const groups = splitByPipe(tokens);
  if (groups.length === 0 || groups.some(group => group.length === 0)) return undefined;
  const commands = groups
    .map(group => parseSimpleCommandFromTokens(group, group.join(' ')))
    .filter((item): item is SimpleCommand => Boolean(item));

  if (commands.length !== groups.length) return undefined;
  return { commands, raw };
}

export function parseShellPipeline(command: string): PipelineCommand | undefined {
  const tokenization = tokenizeShellCommandDetailed(command);
  if (!tokenization.valid || tokenization.tokens.length === 0) return undefined;
  if (tokenization.tokens.some(token => LIST_OPERATORS.has(token.value))) return undefined;

  return parsePipelineTokens(
    tokenization.tokens.map(token => token.value),
    command,
  );
}

export interface ShellListSegment {
  raw: string;
  operatorBefore?: string;
  command?: SimpleCommand;
  commands: SimpleCommand[];
}

export function parseShellList(command: string): ShellListSegment[] {
  const tokens = tokenizeShellCommand(command).map((token) => token.value);
  const segments: ShellListSegment[] = [];
  let current: string[] = [];
  let operatorBefore: string | undefined;

  const pushCurrent = () => {
    if (current.length === 0) return;
    const raw = current.join(' ');
    const pipeline = parsePipelineTokens(current, raw);
    segments.push({
      raw,
      operatorBefore,
      command: pipeline?.commands[0],
      commands: pipeline?.commands ?? [],
    });
    current = [];
  };

  for (const token of tokens) {
    if (token === '|' || LIST_OPERATORS.has(token)) {
      pushCurrent();
      operatorBefore = token;
      continue;
    }
    current.push(token);
  }

  pushCurrent();
  return segments;
}

export function parseShellCommandSegments(command: string): ShellListSegment[] | undefined {
  const tokenization = tokenizeShellCommandDetailed(command);
  if (!tokenization.valid || tokenization.tokens.length === 0) return undefined;

  const segments: ShellListSegment[] = [];
  let current: string[] = [];
  let operatorBefore: string | undefined;

  const pushCurrent = (): boolean => {
    if (current.length === 0) return false;
    const raw = current.join(' ');
    const pipeline = parsePipelineTokens(current, raw);
    if (!pipeline) return false;
    segments.push({
      raw,
      operatorBefore,
      command: pipeline.commands[0],
      commands: pipeline.commands,
    });
    current = [];
    return true;
  };

  for (const token of tokenization.tokens.map(item => item.value)) {
    if (LIST_OPERATORS.has(token)) {
      if (!pushCurrent()) return undefined;
      operatorBefore = token;
      continue;
    }
    current.push(token);
  }

  if (current.length === 0) {
    if (operatorBefore !== ';' && operatorBefore !== '&') return undefined;
  } else if (!pushCurrent()) {
    return undefined;
  }
  return segments;
}

const UNSUPPORTED_CONTROL_COMMANDS = new Set([
  'for',
  'select',
  'while',
  'until',
  'if',
  'then',
  'elif',
  'else',
  'fi',
  'case',
  'esac',
  'do',
  'done',
  'function',
]);

export function parseStaticShellCommandAst(command: string): ShellCommandAst | undefined {
  const tokenization = tokenizeShellCommandDetailed(command);
  if (
    !tokenization.valid ||
    !tokenization.safeForSemanticParsing ||
    tokenization.tokens.length === 0 ||
    tokenization.tokens.some(token => token.value === '&')
  ) {
    return undefined;
  }

  const segments = parseShellCommandSegments(command);
  if (
    !segments ||
    segments.some(segment =>
      segment.commands.some(
        parsed =>
          hasUnsafeSemanticRedirect(parsed) ||
          parsed.hasEnvAssignments === true ||
          UNSUPPORTED_CONTROL_COMMANDS.has(parsed.name.toLowerCase()),
      ),
    )
  ) {
    return undefined;
  }

  return {
    type: 'script',
    pipelines: segments.map(segment => ({
      type: 'pipeline',
      ...(segment.operatorBefore ? { operatorBefore: segment.operatorBefore } : {}),
      commands: segment.commands,
    })),
  };
}
