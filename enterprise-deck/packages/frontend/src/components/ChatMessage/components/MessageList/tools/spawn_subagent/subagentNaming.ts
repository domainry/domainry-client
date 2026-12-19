export interface SubagentRequestView {
  subagentType: string;
  task: string;
  generatedName?: string;
}

const DYNAMIC_SUBAGENT_DISPLAY_NAMES = [
  { prefix: 'code-reviewer-', displayName: 'Code Reviewer' },
  { prefix: 'plan-generator-', displayName: 'Plan Generator' },
] as const;

function getString(
  record: Record<string, unknown> | null | undefined,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const value = record?.[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

function truncateIntentName(value: string): string {
  const firstLine = value
    .split('\n')
    .map(line => line.trim())
    .find(Boolean);
  if (!firstLine) return '';

  const cleaned = firstLine
    .replace(/^[-*#\d.)\s"'“”‘’`]+/, '')
    .replace(/["'“”‘’`]+$/, '')
    .split(/[。！？!?；;]/, 1)[0]
    ?.trim();
  if (!cleaned) return '';

  const words = cleaned.split(/\s+/);
  if (words.length > 1) {
    return words.slice(0, 4).join(' ');
  }
  return Array.from(cleaned).slice(0, 12).join('');
}

function deriveIntentName(task: string): string {
  const firstClause =
    task
      .split('\n')
      .map(line => line.trim())
      .find(Boolean)
      ?.split(/[，。；：,;:]/, 1)[0]
      ?.trim() ?? '';

  const withoutRequestPrefix = firstClause
    .replace(/^(?:please\s+|kindly\s+)/i, '')
    .replace(/^(?:请(?:你|帮我|帮忙)?|麻烦(?:你)?|帮我)\s*/, '');
  const withoutAction = withoutRequestPrefix
    .replace(
      /^(?:设计|创建|制作|实现|开发|构建|检查|核验|验证|研究|调研|分析|撰写|编写|修复|优化|审查|评审)\s*/,
      '',
    )
    .replace(
      /^(?:build|create|design|implement|develop|check|verify|research|investigate|analyze|write|fix|optimize|review|audit)\s+(?:an?\s+|the\s+)?/i,
      '',
    )
    .split(/\s+(?:with|using|for|to|that|which|covering|including)\s+/i, 1)[0]
    ?.trim();

  const concise = truncateIntentName(withoutAction || withoutRequestPrefix);
  if (!concise) return '';
  return concise.replace(/^[a-z]/, character => character.toUpperCase());
}

function isGenericGeneratedName(value: string): boolean {
  return (
    /^(?:task|build|design|research|review|test|image|docs?|refactor|fix|novel|poem)(?:\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+))?$/i.test(
      value,
    ) || /^(?:任务|子任务|工作)(?:[一二三四五六七八九十\d]+)?$/.test(value)
  );
}

export function getSubagentRequests(
  input: Record<string, unknown> | null | undefined,
): SubagentRequestView[] {
  const rawRequests = Array.isArray(input?.requests) ? input.requests : [input];
  const requests = rawRequests.flatMap(request => {
    if (!request || typeof request !== 'object') return [];
    const record = request as Record<string, unknown>;
    const subagentType = getString(record, ['subagent_type']) ?? '';
    const task = getString(record, ['task', 'description', 'instructions']) ?? '';
    const generatedName = getString(record, ['display_name', 'displayName']);
    return subagentType || task
      ? [{ subagentType, task, ...(generatedName ? { generatedName } : {}) }]
      : [];
  });

  return requests.length > 0
    ? requests
    : [
        {
          subagentType: '',
          task: getString(input, ['task', 'description', 'instructions']) ?? '',
        },
      ];
}

export function resolveSubagentName({
  mentionedName,
  generatedName,
  task,
  configuredName,
}: {
  mentionedName?: string;
  generatedName?: string;
  task: string;
  configuredName: string;
}): string {
  if (mentionedName) return mentionedName;

  const conciseGeneratedName = generatedName
    ? truncateIntentName(generatedName)
    : '';
  if (
    conciseGeneratedName &&
    !isGenericGeneratedName(conciseGeneratedName)
  ) {
    return conciseGeneratedName;
  }

  return deriveIntentName(task) || configuredName || 'Subagent';
}

export function getDynamicSubagentDisplayName(subagentType: string): string | undefined {
  return DYNAMIC_SUBAGENT_DISPLAY_NAMES.find(({ prefix }) => subagentType.startsWith(prefix))
    ?.displayName;
}

export function getDynamicSubagentModelKey(
  subagentType: string,
  prefix: string,
): string {
  return subagentType.startsWith(prefix) ? subagentType.slice(prefix.length) : subagentType;
}

export function formatSubagentModelName(modelKey: string): string {
  return modelKey
    .split(/[-_]+/)
    .filter(Boolean)
    .map(part => {
      if (/^\d+(?:\.\d+)*$/.test(part)) return part;
      if (/^(?:gpt|glm|kimi|qwen|byok)$/i.test(part)) return part.toUpperCase();
      return `${part.charAt(0).toUpperCase()}${part.slice(1)}`;
    })
    .join(' ');
}
