import type { ProjectTemplateSummary } from '../types/projectTemplate';

function pickNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.trim() ? value : undefined;
}

export function localizeProjectTemplateSummary(
  template: ProjectTemplateSummary,
  locale: string,
): ProjectTemplateSummary {
  const localized = template.i18n?.[locale];
  return {
    ...template,
    displayTitle: pickNonEmptyString(localized?.title) ?? template.title,
    displayDescription: pickNonEmptyString(localized?.description) ?? template.description,
  };
}
