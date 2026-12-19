import { transformMarkdownProse } from '@verdent/shared/functions';

export function normalizePlanMarkdownContent(content: string): string {
  return transformMarkdownProse(content, value =>
    value.replace(/<br\s*\/?>\n*/g, '\n\n'),
  );
}
