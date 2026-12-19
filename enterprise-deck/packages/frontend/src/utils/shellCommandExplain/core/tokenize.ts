import type { ShellToken } from './types';

const OPERATORS = [
  '2>&1',
  '1>>',
  '2>>',
  '&&',
  '||',
  '>>',
  '1>',
  '2>',
  '&>',
  '|',
  ';',
  '>',
  '<',
  '&',
];

function startsWithOperator(input: string, index: number): string | undefined {
  return OPERATORS.find((operator) => input.startsWith(operator, index));
}

function shouldEscapeBackslash(nextChar: string, quoteChar?: '"'): boolean {
  if (quoteChar) return nextChar === '"' || nextChar === '\\' || nextChar === '$' || nextChar === '`' || nextChar === '\n';
  return /\s/.test(nextChar) || nextChar === '"' || nextChar === "'" || nextChar === '\\' || '|&;<>'.includes(nextChar);
}

export interface ShellTokenizationResult {
  tokens: ShellToken[];
  valid: boolean;
  safeForSemanticParsing: boolean;
}

export function tokenizeShellCommandDetailed(command: string): ShellTokenizationResult {
  const tokens: ShellToken[] = [];
  let current = '';
  let currentQuoted = false;
  let quoteChar: "'" | '"' | undefined;
  let valid = true;
  let safeForSemanticParsing = true;

  const pushCurrent = () => {
    if (current.length === 0) return;
    tokens.push({ value: current, quoted: currentQuoted });
    current = '';
    currentQuoted = false;
  };

  for (let index = 0; index < command.length; index += 1) {
    const char = command[index] ?? '';

    if (quoteChar) {
      if (char === quoteChar) {
        quoteChar = undefined;
        continue;
      }
      if (char === '\\' && quoteChar === '"' && index + 1 < command.length && shouldEscapeBackslash(command[index + 1] ?? '', quoteChar)) {
        index += 1;
        current += command[index] ?? '';
        continue;
      }
      if (quoteChar === '"' && (char === '$' || char === '`')) {
        safeForSemanticParsing = false;
      }
      current += char;
      continue;
    }

    if (char === "'" || char === '"') {
      quoteChar = char;
      currentQuoted = true;
      continue;
    }

    if (char === '\\') {
      if (index + 1 < command.length && shouldEscapeBackslash(command[index + 1] ?? '')) {
        index += 1;
        if (command[index] !== '\n') current += command[index] ?? '';
        continue;
      }
      if (index + 1 >= command.length) {
        valid = false;
      }
    }

    if (char === '$' || char === '`' || '(){}'.includes(char)) {
      safeForSemanticParsing = false;
    }

    if (char === '\n') {
      pushCurrent();
      const previous = tokens.at(-1)?.value;
      if (previous && !['&&', '||', '|', ';', '&'].includes(previous)) {
        tokens.push({ value: ';', quoted: false });
      }
      continue;
    }

    if (/\s/.test(char)) {
      pushCurrent();
      continue;
    }

    const operator = startsWithOperator(command, index);
    if (operator) {
      pushCurrent();
      tokens.push({ value: operator, quoted: false });
      index += operator.length - 1;
      continue;
    }

    current += char;
  }

  pushCurrent();
  if (quoteChar) valid = false;
  return { tokens, valid, safeForSemanticParsing };
}

export function tokenizeShellCommand(command: string): ShellToken[] {
  return tokenizeShellCommandDetailed(command).tokens;
}
