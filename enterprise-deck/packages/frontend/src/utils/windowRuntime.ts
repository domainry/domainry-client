export type AppWindowType = 'manager' | 'project' | 'login';
export type ManagerWindowEntry = 'startup' | 'manual' | 'focus';

function getSearchParams(): URLSearchParams {
  return new URLSearchParams(window.location.search);
}

export function getAppWindowType(): AppWindowType {
  const windowType = getSearchParams().get('window');
  if (windowType === 'login') return 'login';
  if (windowType === 'manager') return 'manager';
  return 'project';
}

export function isManagerWindow(): boolean {
  return getAppWindowType() === 'manager';
}

export function isLoginWindow(): boolean {
  return getAppWindowType() === 'login';
}

export function getManagerWindowEntry(): ManagerWindowEntry {
  const entry = getSearchParams().get('entry');
  if (entry === 'focus') return 'focus';
  return entry === 'startup' ? 'startup' : 'manual';
}

export function getStartupLifecycleId(): string | undefined {
  const startupId = getSearchParams().get('startup_id')?.trim();
  return startupId || undefined;
}
