export const TEMPLATE_QUERY_PARAM = 'template';
export const TN_QUERY_PARAM = 'tn';
export const PID_QUERY_PARAM = 'pid';
export const WPID_QUERY_PARAM = 'wpid';

export function getLaunchTemplateIdFromSearch(search: string): string | null {
  const value = new URLSearchParams(search).get(TEMPLATE_QUERY_PARAM)?.trim();
  return value ? value : null;
}

export function getLaunchTemplateIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  return getLaunchTemplateIdFromSearch(window.location.search);
}

export interface DeepLinkParams {
  templateId: string | null;
  tn: string | null;
  pid: string | null;
  wpid: string | null;
}

export function getDeepLinkParamsFromUrl(): DeepLinkParams {
  if (typeof window === 'undefined') {
    return { templateId: null, tn: null, pid: null, wpid: null };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    templateId: params.get(TEMPLATE_QUERY_PARAM)?.trim() || null,
    tn: params.get(TN_QUERY_PARAM)?.trim() || null,
    pid: params.get(PID_QUERY_PARAM)?.trim() || null,
    wpid: params.get(WPID_QUERY_PARAM)?.trim() || null,
  };
}

export function clearLaunchTemplateParam(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  let changed = false;
  for (const key of [TEMPLATE_QUERY_PARAM, TN_QUERY_PARAM, PID_QUERY_PARAM, WPID_QUERY_PARAM]) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  if (changed) {
    window.history.replaceState(window.history.state, '', url.toString());
  }
}
