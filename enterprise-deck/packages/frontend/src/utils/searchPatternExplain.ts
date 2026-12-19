import { t } from '@lingui/core/macro';

export enum SearchPatternIntent {
  Literal = 'literal',
  AnyOf = 'any-of',
  Exact = 'exact',
  ExactAny = 'exact-any',
  StartsWith = 'starts-with',
  StartsWithAny = 'starts-with-any',
  EndsWith = 'ends-with',
  EndsWithAny = 'ends-with-any',
  Ordered = 'ordered',
  WholeWord = 'whole-word',
  FileExtension = 'file-extension',
  FileName = 'file-name',
  FileNameStartsWith = 'file-name-starts-with',
  FileNameEndsWith = 'file-name-ends-with',
  TaskMarker = 'task-marker',
  TypeDeclaration = 'type-declaration',
  FunctionDeclaration = 'function-declaration',
  FunctionUsage = 'function-usage',
  ImportStatement = 'import-statement',
  ApiRouteDefinition = 'api-route-definition',
  TestDefinition = 'test-definition',
  ErrorHandling = 'error-handling',
  ConsoleOutput = 'console-output',
  WebAddress = 'web-address',
  EmailAddress = 'email-address',
  Uuid = 'uuid',
  IpAddress = 'ip-address',
  DateValue = 'date-value',
  ColorValue = 'color-value',
  NumberValue = 'number-value',
  EmptyLine = 'empty-line',
  Keywords = 'keywords',
  RelatedContent = 'related-content',
  RelatedFiles = 'related-files',
}

export type SearchPatternSyntax = 'auto' | 'glob' | 'regex';
export type SearchActivityStatus = 'loading' | 'success' | 'empty' | 'error';

export interface SearchPatternExplanation {
  intent: SearchPatternIntent;
  terms: string[];
}

const MAX_TERMS = 4;
const MAX_TERM_LENGTH = 80;
const REGEX_META = new Set(['.', '*', '+', '?', '(', ')', '[', ']', '{', '}', '|', '^', '$']);
const ESCAPED_LITERAL_CHARACTERS = new Set([
  '.',
  '*',
  '+',
  '?',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  '|',
  '^',
  '$',
  '/',
  '-',
  '_',
  ':',
  '#',
  '@',
  '\\',
  '"',
  "'",
]);

function explanation(
  intent: SearchPatternIntent,
  ...terms: Array<string | undefined>
): SearchPatternExplanation {
  return {
    intent,
    terms: [...new Set(terms.filter((term): term is string => Boolean(term?.trim())).map(term => term.trim()))]
      .slice(0, MAX_TERMS)
      .map(term => term.slice(0, MAX_TERM_LENGTH)),
  };
}

function stripRegexDelimiters(pattern: string): string {
  const match = pattern.match(/^\/(.*)\/[dgimsuvy]*$/s);
  return match?.[1] ?? pattern;
}

function stripInlineFlags(pattern: string): string {
  return pattern.replace(/^\(\?[dgimsuvy-]+\)/, '');
}

function unwrapOuterGroup(pattern: string): string {
  const prefixLength = pattern.startsWith('(?:') ? 3 : pattern.startsWith('(') ? 1 : 0;
  if (prefixLength === 0 || !pattern.endsWith(')')) return pattern;

  let depth = 0;
  let escaped = false;
  let inCharacterClass = false;
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index] ?? '';
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      continue;
    }
    if (char === '[') inCharacterClass = true;
    if (char === ']') inCharacterClass = false;
    if (inCharacterClass) continue;
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (depth === 0 && index < pattern.length - 1) return pattern;
  }
  return depth === 0 ? pattern.slice(prefixLength, -1) : pattern;
}

function splitTopLevelAlternatives(pattern: string): string[] | undefined {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let escaped = false;
  let inCharacterClass = false;

  for (const char of pattern) {
    if (escaped) {
      current += `\\${char}`;
      escaped = false;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      continue;
    }
    if (char === '[') inCharacterClass = true;
    if (char === ']') inCharacterClass = false;
    if (!inCharacterClass) {
      if (char === '(') depth += 1;
      if (char === ')') depth -= 1;
      if (char === '|' && depth === 0) {
        parts.push(current);
        current = '';
        continue;
      }
    }
    current += char;
  }

  if (escaped) current += '\\';
  if (parts.length === 0) return undefined;
  parts.push(current);
  return parts.every(Boolean) ? parts : undefined;
}

function normalizeCasePairClasses(pattern: string): string {
  return pattern.replace(/\[([A-Za-z])([A-Za-z])\]/g, (match, first: string, second: string) =>
    first.toLocaleLowerCase() === second.toLocaleLowerCase()
      ? first.toLocaleLowerCase()
      : match,
  );
}

function decodeRegexLiteral(pattern: string): string | undefined {
  let result = '';
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index] ?? '';
    if (REGEX_META.has(char)) return undefined;
    if (char !== '\\') {
      result += char;
      continue;
    }

    const next = pattern[index + 1];
    if (!next) return undefined;
    if (ESCAPED_LITERAL_CHARACTERS.has(next)) {
      result += next;
      index += 1;
      continue;
    }
    if (next === 't' || next === 'n' || next === 'r') {
      result += ' ';
      index += 1;
      continue;
    }
    if (next === 'x' && /^[0-9A-Fa-f]{2}$/.test(pattern.slice(index + 2, index + 4))) {
      result += String.fromCodePoint(Number.parseInt(pattern.slice(index + 2, index + 4), 16));
      index += 3;
      continue;
    }
    if (next === 'u' && /^[0-9A-Fa-f]{4}$/.test(pattern.slice(index + 2, index + 6))) {
      result += String.fromCodePoint(Number.parseInt(pattern.slice(index + 2, index + 6), 16));
      index += 5;
      continue;
    }
    return undefined;
  }
  const normalized = result.replace(/\s+/g, ' ').trim();
  return normalized || undefined;
}

function literalAlternatives(pattern: string): string[] | undefined {
  const alternatives = splitTopLevelAlternatives(unwrapOuterGroup(pattern));
  if (!alternatives || alternatives.length > MAX_TERMS) return undefined;
  const values = alternatives.map(item => decodeRegexLiteral(item));
  return values.every((value): value is string => Boolean(value)) ? values : undefined;
}

function explainGlob(pattern: string): SearchPatternExplanation {
  const normalized = pattern.trim().replace(/^\.\//, '');
  const braceExtension = normalized.match(/^(?:\*\*\/)?\*\.\{([^{}]+)\}$/);
  if (braceExtension) {
    const extensions = braceExtension[1]
      ?.split(',')
      .filter(Boolean)
      .slice(0, MAX_TERMS)
      .map(extension => `.${extension}`);
    if (extensions?.length) return explanation(SearchPatternIntent.FileExtension, ...extensions);
  }

  const extension = normalized.match(/^(?:\*\*\/)?\*\.([A-Za-z0-9_-]+)$/);
  if (extension?.[1]) return explanation(SearchPatternIntent.FileExtension, `.${extension[1]}`);

  const baseName = normalized.split('/').at(-1) ?? normalized;
  if (!/[?[\]{}]/.test(baseName)) {
    if (/^[^*]+\*$/.test(baseName)) {
      return explanation(SearchPatternIntent.FileNameStartsWith, baseName.slice(0, -1));
    }
    if (/^\*[^*]+$/.test(baseName)) {
      return explanation(SearchPatternIntent.FileNameEndsWith, baseName.slice(1));
    }
    if (!baseName.includes('*')) return explanation(SearchPatternIntent.FileName, baseName);
  }
  return explanation(SearchPatternIntent.RelatedFiles);
}

function explainKnownRegex(pattern: string): SearchPatternExplanation | undefined {
  const lower = pattern.toLocaleLowerCase();
  if (/^\^?\\s\*[+$]?\$?$/.test(pattern)) return explanation(SearchPatternIntent.EmptyLine);
  if (/(?:todo|fixme|hack|xxx)(?:\\b)?(?:\||$)/i.test(pattern)) {
    return explanation(SearchPatternIntent.TaskMarker);
  }
  if (
    lower.includes('(?:class|interface|type)') ||
    (lower.includes('class') && lower.includes('\\s')) ||
    (lower.includes('interface') && lower.includes('\\s'))
  ) {
    return explanation(SearchPatternIntent.TypeDeclaration);
  }
  if (
    lower.includes('function\\s') ||
    lower.includes('=>') ||
    lower.includes('async\\s+function')
  ) {
    return explanation(SearchPatternIntent.FunctionDeclaration);
  }
  if (
    lower.includes('import\\s') ||
    lower.includes('from\\s') ||
    lower.includes('require\\s*\\(')
  ) {
    return explanation(SearchPatternIntent.ImportStatement);
  }
  if (lower.includes('t\\.router') && lower.includes('p\\.')) {
    return explanation(SearchPatternIntent.ApiRouteDefinition);
  }
  if (
    lower.includes('describe\\s*\\(') ||
    lower.includes('test\\s*\\(') ||
    lower.includes('it\\s*\\(')
  ) {
    return explanation(SearchPatternIntent.TestDefinition);
  }
  if (lower.includes('throw\\s') || lower.includes('catch\\s*\\(')) {
    return explanation(SearchPatternIntent.ErrorHandling);
  }
  if (lower.includes('console\\.') || lower.includes('print\\s*\\(')) {
    return explanation(SearchPatternIntent.ConsoleOutput);
  }
  if (pattern.endsWith('\\(')) {
    let functionPattern = pattern.slice(0, -2);
    if (functionPattern.endsWith('\\s*')) functionPattern = functionPattern.slice(0, -3);
    functionPattern = functionPattern.replace(/^\^?\\b/, '');
    const functionBody = unwrapOuterGroup(functionPattern);
    const functionNames = literalAlternatives(functionBody);
    if (functionNames) return explanation(SearchPatternIntent.FunctionUsage, ...functionNames);
    const functionName = decodeRegexLiteral(functionBody);
    if (functionName) return explanation(SearchPatternIntent.FunctionUsage, functionName);
  }
  if (lower.includes('https?') || lower.includes('https?:')) {
    return explanation(SearchPatternIntent.WebAddress);
  }
  if (pattern.includes('@') && (lower.includes('[a-z') || lower.includes('\\w'))) {
    return explanation(SearchPatternIntent.EmailAddress);
  }
  if (/\[0-9a-f[^\]]*\].*\{8\}.*\{4\}.*\{4\}.*\{4\}.*\{12\}/i.test(pattern)) {
    return explanation(SearchPatternIntent.Uuid);
  }
  if ((pattern.match(/\\d\{1,3\}/g)?.length ?? 0) >= 4) {
    return explanation(SearchPatternIntent.IpAddress);
  }
  if (/\\d\{4\}.*\\d\{2\}.*\\d\{2\}/.test(pattern)) {
    return explanation(SearchPatternIntent.DateValue);
  }
  if (pattern.includes('#') && /\[0-9a-f[^\]]*\].*\{(?:3|6|8)\}/i.test(pattern)) {
    return explanation(SearchPatternIntent.ColorValue);
  }
  if (/^\^?\\d(?:[+*]|\{\d+(?:,\d*)?\})\$?$/.test(pattern)) {
    return explanation(SearchPatternIntent.NumberValue);
  }
  return undefined;
}

function extractKeywordHints(pattern: string): string[] {
  const hints: string[] = [];
  let current = '';
  let inCharacterClass = false;

  const flush = () => {
    const value = current
      .trim()
      .replace(/^[^\p{L}\p{N}_$]+|[^\p{L}\p{N}_$]+$/gu, '');
    const meaningfulCharacterCount = value.match(/[\p{L}\p{N}_$]/gu)?.length ?? 0;
    if (meaningfulCharacterCount >= 2 && !/^\d+$/.test(value)) hints.push(value);
    current = '';
  };

  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index] ?? '';
    if (char === '[') {
      flush();
      inCharacterClass = true;
      continue;
    }
    if (char === ']') {
      inCharacterClass = false;
      continue;
    }
    if (inCharacterClass) continue;
    if (char === '\\') {
      const next = pattern[index + 1];
      if (next && ESCAPED_LITERAL_CHARACTERS.has(next)) current += next;
      else flush();
      index += 1;
      continue;
    }
    if (!/[\p{L}\p{N}_$-]/u.test(char)) {
      flush();
      continue;
    }
    current += char;
  }
  flush();
  return [...new Set(hints)].slice(0, MAX_TERMS);
}

function explainRegex(input: string): SearchPatternExplanation {
  const pattern = normalizeCasePairClasses(stripInlineFlags(stripRegexDelimiters(input.trim())));
  if (!pattern) return explanation(SearchPatternIntent.RelatedContent);

  const known = explainKnownRegex(pattern);
  if (known) return known;

  if (pattern.startsWith('\\.') && pattern.endsWith('$')) {
    const suffixBody = unwrapOuterGroup(pattern.slice(2, -1));
    const extensions = literalAlternatives(suffixBody)?.map(item => `.${item}`);
    if (extensions?.length) return explanation(SearchPatternIntent.EndsWithAny, ...extensions);
    const extension = decodeRegexLiteral(suffixBody);
    if (extension) return explanation(SearchPatternIntent.EndsWith, `.${extension}`);
  }

  const isExact = pattern.startsWith('^') && pattern.endsWith('$');
  const withoutAnchors = pattern.slice(isExact ? 1 : 0, isExact ? -1 : undefined);
  const unwrapped = unwrapOuterGroup(withoutAnchors);
  const alternatives = literalAlternatives(unwrapped);
  if (alternatives) {
    if (isExact) return explanation(SearchPatternIntent.ExactAny, ...alternatives);
    return explanation(SearchPatternIntent.AnyOf, ...alternatives);
  }
  if (isExact) {
    const literal = decodeRegexLiteral(unwrapped);
    if (literal) return explanation(SearchPatternIntent.Exact, literal);
  }

  if (pattern.startsWith('^')) {
    const body = pattern.slice(1);
    const startsWithAlternatives = literalAlternatives(body);
    if (startsWithAlternatives) {
      return explanation(SearchPatternIntent.StartsWithAny, ...startsWithAlternatives);
    }
    const literal = decodeRegexLiteral(body.replace(/\\b$/, ''));
    if (literal) return explanation(SearchPatternIntent.StartsWith, literal);
  }

  if (pattern.endsWith('$')) {
    const body = pattern.slice(0, -1);
    const endsWithAlternatives = literalAlternatives(body);
    if (endsWithAlternatives) {
      return explanation(SearchPatternIntent.EndsWithAny, ...endsWithAlternatives);
    }
    const literal = decodeRegexLiteral(body.replace(/^\\b/, ''));
    if (literal) return explanation(SearchPatternIntent.EndsWith, literal);
  }

  if (pattern.startsWith('\\b') && pattern.endsWith('\\b')) {
    const literal = decodeRegexLiteral(pattern.slice(2, -2));
    if (literal) return explanation(SearchPatternIntent.WholeWord, literal);
  }

  const orderedParts = pattern.split(/\.\*[?+]?|\.\+/).map(part => decodeRegexLiteral(part));
  if (orderedParts.length >= 2 && orderedParts.every((part): part is string => Boolean(part))) {
    return explanation(SearchPatternIntent.Ordered, ...orderedParts);
  }

  const literal = decodeRegexLiteral(pattern);
  if (literal) return explanation(SearchPatternIntent.Literal, literal);

  const hints = extractKeywordHints(pattern);
  if (hints.length > 0) return explanation(SearchPatternIntent.Keywords, ...hints);
  return explanation(SearchPatternIntent.RelatedContent);
}

export function explainSearchPattern(
  pattern: string | undefined,
  syntax: SearchPatternSyntax = 'auto',
): SearchPatternExplanation {
  if (!pattern?.trim()) {
    return explanation(syntax === 'glob' ? SearchPatternIntent.RelatedFiles : SearchPatternIntent.RelatedContent);
  }
  if (syntax === 'glob') return explainGlob(pattern);
  if (syntax === 'auto' && /^(?:\*\*\/)?\*[^|()[\]$^+\\]*$/.test(pattern.trim())) {
    return explainGlob(pattern);
  }
  return explainRegex(pattern);
}

function formatTerm(term: string): string {
  return `“${term}”`;
}

function formatTerms(terms: string[], locale: string): string {
  const quoted = terms.map(formatTerm);
  if (quoted.length <= 1) return quoted[0] ?? '';
  return quoted.join(locale.toLocaleLowerCase().startsWith('zh') ? '、' : ', ');
}

export function formatSearchPatternDescription(
  value: SearchPatternExplanation,
  locale: string,
): string {
  const first = formatTerm(value.terms[0] ?? '');
  const terms = formatTerms(value.terms, locale);
  switch (value.intent) {
    case SearchPatternIntent.Literal:
      return t`content containing ${first}`;
    case SearchPatternIntent.AnyOf:
      return t`content containing any of ${terms}`;
    case SearchPatternIntent.Exact:
      return t`content exactly matching ${first}`;
    case SearchPatternIntent.ExactAny:
      return t`content exactly matching any of ${terms}`;
    case SearchPatternIntent.StartsWith:
      return t`content starting with ${first}`;
    case SearchPatternIntent.StartsWithAny:
      return t`content starting with any of ${terms}`;
    case SearchPatternIntent.EndsWith:
      return t`content ending with ${first}`;
    case SearchPatternIntent.EndsWithAny:
      return t`content ending with any of ${terms}`;
    case SearchPatternIntent.Ordered:
      return t`content containing these items in order: ${terms}`;
    case SearchPatternIntent.WholeWord:
      return t`the complete word ${first}`;
    case SearchPatternIntent.FileExtension:
      return t`files with any of these extensions: ${terms}`;
    case SearchPatternIntent.FileName:
      return t`the file named ${first}`;
    case SearchPatternIntent.FileNameStartsWith:
      return t`files whose names start with ${first}`;
    case SearchPatternIntent.FileNameEndsWith:
      return t`files whose names end with ${first}`;
    case SearchPatternIntent.TaskMarker:
      return t`unfinished-task markers in the code`;
    case SearchPatternIntent.TypeDeclaration:
      return t`class, interface, or type definitions`;
    case SearchPatternIntent.FunctionDeclaration:
      return t`function definitions`;
    case SearchPatternIntent.FunctionUsage:
      return value.terms.length > 1
        ? t`uses of any of these functions: ${terms}`
        : t`uses of the function ${first}`;
    case SearchPatternIntent.ImportStatement:
      return t`code import statements`;
    case SearchPatternIntent.ApiRouteDefinition:
      return t`API route definitions`;
    case SearchPatternIntent.TestDefinition:
      return t`test definitions`;
    case SearchPatternIntent.ErrorHandling:
      return t`error handling code`;
    case SearchPatternIntent.ConsoleOutput:
      return t`debug or console output code`;
    case SearchPatternIntent.WebAddress:
      return t`web addresses`;
    case SearchPatternIntent.EmailAddress:
      return t`email addresses`;
    case SearchPatternIntent.Uuid:
      return t`UUID identifiers`;
    case SearchPatternIntent.IpAddress:
      return t`IP addresses`;
    case SearchPatternIntent.DateValue:
      return t`date values`;
    case SearchPatternIntent.ColorValue:
      return t`color values`;
    case SearchPatternIntent.NumberValue:
      return t`number values`;
    case SearchPatternIntent.EmptyLine:
      return t`empty lines`;
    case SearchPatternIntent.Keywords:
      return t`content related to ${terms}`;
    case SearchPatternIntent.RelatedFiles:
      return t`relevant files`;
    case SearchPatternIntent.RelatedContent:
      return t`relevant content`;
  }
}

export function formatSearchActivity(
  value: SearchPatternExplanation,
  status: SearchActivityStatus,
  locale: string,
): string {
  const description = formatSearchPatternDescription(value, locale);
  if (status === 'loading') return t`Searching for ${description}…`;
  if (status === 'empty') return t`No ${description} found`;
  if (status === 'error') return t`Failed to search for ${description}`;
  return t`Searched for ${description}`;
}
