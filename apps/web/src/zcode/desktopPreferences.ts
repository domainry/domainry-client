import type { Workspace } from '@praxis/protocol';
import type { IdentitySession } from '../console_auth.js';

type Account = { controlUrl: string; session: IdentitySession };

function key(account: Account, name: string) {
  const { controlUrl, session } = account;
  return 'praxis:' + name + ':' + JSON.stringify([controlUrl, session.tenantId, session.user.user_id]);
}

export function rememberWorkspace(account: Account, workspace: Workspace) {
  try {
    localStorage.setItem(key(account, 'last-workspace'), JSON.stringify([workspace.workspaceId, workspace.createdAt]));
  } catch {
    // A storage failure must not prevent submission.
  }
}

export function lastWorkspace(account: Account, workspaces: Workspace[]) {
  try {
    const value = JSON.parse(localStorage.getItem(key(account, 'last-workspace')) ?? 'null');
    if (!Array.isArray(value) || value.length !== 2) return;
    return workspaces.find(ws => ws.status === 'ready' && ws.activeRuntimeId &&
      ws.workspaceId === value[0] && ws.createdAt === value[1]);
  } catch {
    return;
  }
}

const toggles = ['messageStreamShowReasoning', 'messageStreamShowTodos', 'computerUseComposerEntryHidden',
  'fileTreeHtmlClickOpensBrowser', 'totalTokensReminderEnabled'] as const;

function preferences(input: Record<string, unknown>) {
  const result: Record<string, unknown> = {};
  for (const field of toggles) {
    if (typeof input[field] === 'boolean') result[field] = input[field];
  }
  const bindings = input.shortcutBindings;
  if (bindings && typeof bindings === 'object' && !Array.isArray(bindings)) {
    result.shortcutBindings = Object.fromEntries(Object.entries(bindings).filter(([command, keys]) =>
      /^[a-z][a-zA-Z0-9_.-]{0,99}$/.test(command) && Array.isArray(keys) &&
      keys.every(k => typeof k === 'string' && k.length < 128)));
  }
  return result;
}

export function readPreferences(account: Account) {
  try {
    return preferences(JSON.parse(localStorage.getItem(key(account, 'display')) ?? '{}'));
  } catch {
    return {};
  }
}

export function savePreferences(account: Account, settings: Record<string, unknown>, patch: Record<string, unknown>) {
  if (['shortcutBindings', ...toggles].some(field => Object.hasOwn(patch, field))) {
    localStorage.setItem(key(account, 'display'), JSON.stringify(preferences({ ...settings, ...patch })));
  }
}
