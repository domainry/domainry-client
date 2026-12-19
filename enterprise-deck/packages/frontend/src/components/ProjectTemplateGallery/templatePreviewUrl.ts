export const TEMPLATE_PREVIEW_QUERY_PARAM = 'template_preview';
export const TEMPLATE_PREVIEW_QUERY_VALUE = '1';

export function buildTemplatePreviewUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;

  try {
    const url = new URL(rawUrl);
    url.searchParams.set(TEMPLATE_PREVIEW_QUERY_PARAM, TEMPLATE_PREVIEW_QUERY_VALUE);
    return url.toString();
  } catch {
    const hashIndex = rawUrl.indexOf('#');
    const base = hashIndex === -1 ? rawUrl : rawUrl.slice(0, hashIndex);
    const hash = hashIndex === -1 ? '' : rawUrl.slice(hashIndex);
    const queryIndex = base.indexOf('?');
    if (queryIndex === -1) {
      return `${base}?${TEMPLATE_PREVIEW_QUERY_PARAM}=${TEMPLATE_PREVIEW_QUERY_VALUE}${hash}`;
    }

    const path = base.slice(0, queryIndex);
    const query = base.slice(queryIndex + 1);
    const nextQueryParts: string[] = [];
    let replaced = false;

    for (const part of query.split('&')) {
      const key = part.split('=')[0];
      if (key === TEMPLATE_PREVIEW_QUERY_PARAM) {
        if (!replaced) {
          nextQueryParts.push(`${TEMPLATE_PREVIEW_QUERY_PARAM}=${TEMPLATE_PREVIEW_QUERY_VALUE}`);
          replaced = true;
        }
        continue;
      }
      if (part) nextQueryParts.push(part);
    }

    if (!replaced) {
      nextQueryParts.push(`${TEMPLATE_PREVIEW_QUERY_PARAM}=${TEMPLATE_PREVIEW_QUERY_VALUE}`);
    }

    return `${path}?${nextQueryParts.join('&')}${hash}`;
  }
}
