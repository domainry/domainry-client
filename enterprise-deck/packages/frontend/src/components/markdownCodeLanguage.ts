export function extractMarkdownCodeLanguage(
  className: string | undefined,
): string | null {
  return /(?:^|\s)language-([^\s]+)/.exec(className ?? '')?.[1] ?? null;
}
