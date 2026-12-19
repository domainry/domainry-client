const TASK_CREATE_RE = /verdent-manager\s+(?:task\s+create|create-task)(?=\s|$)/;
const MESSAGE_SEND_RE = /verdent-manager\s+message\s+send/;
const MESSAGE_CONTROL_RE = /verdent-manager\s+message\s+control/;
const TASK_WAIT_RE = /verdent-manager\s+task\s+wait/;
const TASK_STOP_RE = /verdent-manager\s+task\s+stop/;
const UI_UPDATE_PERSONALIZATION_RE = /verdent-manager\s+ui\s+update-personalization/;
const TASK_CREATE_GLOBAL_RE = /verdent-manager\s+(?:task\s+create|create-task)(?=\s|$)/g;
const MANAGER_PATH_RE =
  /"([^"\n$]*verdent-manager)"|'([^'\n$]*verdent-manager)'|([^"'$\s]*verdent-manager)/g;
const VAR_ASSIGNMENT_RE =
  /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(?:"([^"\n]+)"|'([^'\n]+)'|([^\s"']+))/gm;
const TASK_ID_RE = /--task-id\s+(?:"([^"\n]+)"|'([^'\n]+)'|([^\s"']+))/;

export type ManagerTaskCommandReferenceKind = 'created' | 'referenced';

export interface ManagerTaskCommandReference {
  taskId: string;
  kind: ManagerTaskCommandReferenceKind;
  taskSource?: 'local' | 'cloud';
  projectSource?: 'local' | 'cloud';
  projectId?: number;
}

export interface ParsedManagerTaskCreate {
  taskId: string;
  taskSource?: 'local' | 'cloud';
  projectSource?: 'local' | 'cloud';
  projectId?: number;
}

function normalizeManagerCommand(command: string): string {
  const aliasNames = new Set<string>();
  let assignmentMatch: RegExpExecArray | null;

  while ((assignmentMatch = VAR_ASSIGNMENT_RE.exec(command)) !== null) {
    const rawValue = assignmentMatch[2] ?? assignmentMatch[3] ?? assignmentMatch[4] ?? '';
    if (rawValue.includes('verdent-manager')) {
      aliasNames.add(assignmentMatch[1]);
    }
  }

  let normalized = command.replace(MANAGER_PATH_RE, 'verdent-manager');

  for (const alias of aliasNames) {
    const aliasRefRe = new RegExp(`(["']?)\\$${alias}\\1`, 'g');
    normalized = normalized.replace(aliasRefRe, 'verdent-manager');
    const bracedAliasRefRe = new RegExp(`\\$\\{${alias}\\}`, 'g');
    normalized = normalized.replace(bracedAliasRefRe, 'verdent-manager');
  }

  return normalized;
}

function extractFlag(command: string, re: RegExp): string | null {
  const m = command.match(re);
  if (!m) return null;
  return m[1] ?? m[2] ?? m[3] ?? null;
}

export function isManagerTaskCreate(command: string): boolean {
  return TASK_CREATE_RE.test(normalizeManagerCommand(command));
}

export function isManagerMessageSend(command: string): boolean {
  return MESSAGE_SEND_RE.test(normalizeManagerCommand(command));
}

export function isManagerMessageControl(command: string): boolean {
  return MESSAGE_CONTROL_RE.test(normalizeManagerCommand(command));
}

export function isManagerTaskWait(command: string): boolean {
  return TASK_WAIT_RE.test(normalizeManagerCommand(command));
}

export function isManagerTaskStop(command: string): boolean {
  return TASK_STOP_RE.test(normalizeManagerCommand(command));
}

export function isManagerUiUpdatePersonalization(command: string): boolean {
  return UI_UPDATE_PERSONALIZATION_RE.test(normalizeManagerCommand(command));
}

export function isManagerCommand(command: string): boolean {
  return (
    isManagerTaskCreate(command) ||
    isManagerMessageSend(command) ||
    isManagerMessageControl(command) ||
    isManagerTaskWait(command) ||
    isManagerTaskStop(command) ||
    isManagerUiUpdatePersonalization(command)
  );
}

function parseAllJsonResults(result: string | undefined): Record<string, unknown>[] {
  if (!result) return [];
  const results: Record<string, unknown>[] = [];
  const jsonRe = /\{[^{}]*\}/g;
  let m: RegExpExecArray | null;
  while ((m = jsonRe.exec(result)) !== null) {
    try {
      results.push(JSON.parse(m[0]) as Record<string, unknown>);
    } catch {
      // Ignore invalid JSON fragments in mixed command output.
    }
  }
  return results;
}

function readSource(value: unknown): 'local' | 'cloud' | undefined {
  return value === 'local' || value === 'cloud' ? value : undefined;
}

function readProjectId(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function createParsedTask(input: {
  taskId: string;
  taskSource?: 'local' | 'cloud';
  projectSource?: 'local' | 'cloud';
  projectId?: number;
}): ParsedManagerTaskCreate {
  return {
    taskId: input.taskId,
    ...(input.taskSource ? { taskSource: input.taskSource } : {}),
    ...(input.projectSource ? { projectSource: input.projectSource } : {}),
    ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
  };
}

function extractTaskCreates(result: string | undefined): ParsedManagerTaskCreate[] {
  if (!result) return [];

  const tasks: ParsedManagerTaskCreate[] = [];
  const seen = new Set<string>();
  const pushTask = (jsonResult: Record<string, unknown>) => {
    const value = typeof jsonResult.taskId === 'string' ? jsonResult.taskId : undefined;
    const taskId = value?.trim();
    if (!taskId || seen.has(taskId)) return;
    seen.add(taskId);
    tasks.push(createParsedTask({
      taskId,
      taskSource: readSource(jsonResult.taskSource),
      projectSource: readSource(jsonResult.projectSource),
      projectId: readProjectId(jsonResult.projectId),
    }));
  };

  for (const jsonResult of parseAllJsonResults(result)) {
    if (jsonResult.success === true && typeof jsonResult.taskId === 'string') {
      pushTask(jsonResult);
    }
  }

  return tasks;
}

function parseSingleTaskCreate(
  task: ParsedManagerTaskCreate | null | undefined,
): ParsedManagerTaskCreate | null {
  const normalizedTaskId = task?.taskId.trim() ?? '';
  if (!normalizedTaskId) return null;
  return createParsedTask({ ...task, taskId: normalizedTaskId });
}

export function parseTaskCreate(
  command: string,
  toolResult: string | undefined,
): ParsedManagerTaskCreate | null {
  return parseAllTaskCreates(command, toolResult)[0] ?? null;
}

export function parseAllTaskCreates(
  command: string,
  toolResult: string | undefined,
): ParsedManagerTaskCreate[] {
  const normalizedCommand = normalizeManagerCommand(command);
  const matchCount = (normalizedCommand.match(TASK_CREATE_GLOBAL_RE) ?? []).length;
  const tasks = extractTaskCreates(toolResult);

  if (matchCount === 0) {
    return [];
  }

  if (matchCount === 1) {
    const parsed = parseSingleTaskCreate(tasks[0] ?? null);
    return parsed ? [parsed] : [];
  }

  const output: ParsedManagerTaskCreate[] = [];
  const limit = Math.min(matchCount, tasks.length);
  for (let taskIdx = 0; taskIdx < limit; taskIdx += 1) {
    const parsed = parseSingleTaskCreate(tasks[taskIdx] ?? null);
    if (parsed) output.push(parsed);
  }

  return output;
}

export function parseReferencedTaskId(command: string): string | null {
  const normalizedCommand = normalizeManagerCommand(command);
  if (
    !isManagerMessageSend(normalizedCommand) &&
    !isManagerMessageControl(normalizedCommand) &&
    !isManagerTaskWait(normalizedCommand) &&
    !isManagerTaskStop(normalizedCommand)
  ) {
    return null;
  }

  return extractFlag(normalizedCommand, TASK_ID_RE);
}

export function parseManagerTaskCommandReferences(
  command: string,
  toolResult: string | undefined,
): ManagerTaskCommandReference[] {
  return [
    ...parseAllTaskCreates(command, toolResult).map(parsedTask => ({
      ...parsedTask,
      kind: 'created' as const,
    })),
    ...(parseReferencedTaskId(command)
      ? [{ taskId: parseReferencedTaskId(command) as string, kind: 'referenced' as const }]
      : []),
  ];
}
