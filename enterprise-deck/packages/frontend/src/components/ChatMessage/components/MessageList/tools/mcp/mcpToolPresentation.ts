import { t } from '@lingui/core/macro';

export interface McpToolPresentation {
  label: string;
  resultText: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseResult(value: unknown): unknown {
  if (typeof value !== 'string') return value;

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function readableWords(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function readableName(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, character => character.toUpperCase());
}

function extractText(value: unknown): string | undefined {
  const parsed = parseResult(value);
  if (typeof parsed === 'string') {
    const trimmed = parsed.trim();
    return trimmed || undefined;
  }

  if (Array.isArray(parsed)) {
    const text = parsed
      .map(item => extractText(item))
      .filter((item): item is string => Boolean(item))
      .join('\n');
    return text || undefined;
  }

  if (!isRecord(parsed)) return undefined;

  for (const key of ['error', 'message', 'summary', 'result', 'output', 'text']) {
    const text = extractText(parsed[key]);
    if (text) return text;
  }

  const content = extractText(parsed.content);
  if (content) return content;

  if (typeof parsed.type === 'string') return undefined;

  try {
    return JSON.stringify(parsed, null, 2);
  } catch {
    return undefined;
  }
}

function getToolParts(toolName: string): {
  action: string;
  subject: string;
  server: string;
} {
  const withoutPrefix = toolName.replace(/^mcp_/, '');
  const [serverPart = '', actionPart = ''] = withoutPrefix.split(/_(.+)/);
  const [action = 'run', ...subjectParts] = actionPart.split('_');

  return {
    action: action.toLowerCase(),
    subject: readableWords(subjectParts.join('_') || 'request'),
    server: readableName(serverPart || 'connected service'),
  };
}

function describeAction(
  action: string,
  subject: string,
  server: string,
  failed: boolean,
): string {
  switch (action) {
    case 'get':
    case 'read':
    case 'fetch':
      return failed
        ? t`Couldn’t read ${subject} from ${server}`
        : t`Read ${subject} from ${server}`;
    case 'list':
      return failed
        ? t`Couldn’t list ${subject} from ${server}`
        : t`Listed ${subject} from ${server}`;
    case 'search':
    case 'find':
      return failed
        ? t`Couldn’t search ${subject} in ${server}`
        : t`Searched ${subject} in ${server}`;
    case 'create':
    case 'add':
      return failed
        ? t`Couldn’t create ${subject} in ${server}`
        : t`Created ${subject} in ${server}`;
    case 'update':
    case 'edit':
    case 'set':
      return failed
        ? t`Couldn’t update ${subject} in ${server}`
        : t`Updated ${subject} in ${server}`;
    case 'delete':
    case 'remove':
      return failed
        ? t`Couldn’t remove ${subject} from ${server}`
        : t`Removed ${subject} from ${server}`;
    case 'send':
    case 'post':
      return failed
        ? t`Couldn’t send ${subject} with ${server}`
        : t`Sent ${subject} with ${server}`;
    case 'open':
      return failed
        ? t`Couldn’t open ${subject} in ${server}`
        : t`Opened ${subject} in ${server}`;
    default:
      return failed
        ? t`${server} couldn’t complete ${subject}`
        : t`Completed ${subject} with ${server}`;
  }
}

function humanizeResultText(rawText: string | undefined, fallback: string): string {
  if (!rawText) return fallback;

  const normalized = rawText.replace(/\s+/g, ' ').trim();
  const connectionError = normalized.match(
    /^Error (?:getting|reading|fetching) (.+?): Not connected to (.+?)\.\s*Attempting to connect\.{0,3}$/i,
  );
  if (connectionError) {
    const subject = readableWords(connectionError[1] ?? 'requested information');
    const service = readableName(connectionError[2] ?? 'the service');
    return t`${service} isn’t connected, so ${subject} couldn’t be read. Verdent tried to connect automatically.`;
  }

  const error = normalized.match(/^Error(?:\s+[^:]+)?:\s*(.+)$/i);
  if (error?.[1]) return error[1];

  return rawText.trim();
}

export function getMcpToolPresentation(
  toolName: string,
  toolResult: unknown,
  isError: boolean,
): McpToolPresentation {
  const resultText = extractText(toolResult);
  const looksLikeError = Boolean(resultText && /^\s*(?:error|failed)\b/i.test(resultText));
  const { action, subject, server } = getToolParts(toolName);
  const label = describeAction(action, subject, server, isError || looksLikeError);

  return {
    label,
    resultText: humanizeResultText(resultText, label),
  };
}
