interface MarkdownCodeFence {
  char: string;
  length: number;
}

interface MarkdownRegion {
  code: boolean;
  value: string;
}

function appendMarkdownRegion(
  regions: MarkdownRegion[],
  code: boolean,
  value: string,
): void {
  if (!value) return;
  const previous = regions[regions.length - 1];
  if (previous?.code === code) {
    previous.value += value;
    return;
  }
  regions.push({ code, value });
}

function splitAroundFencedAndIndentedCode(content: string): MarkdownRegion[] {
  const regions: MarkdownRegion[] = [];
  let fence: MarkdownCodeFence | null = null;

  for (const line of content.match(/[^\n]*(?:\n|$)/g) ?? []) {
    if (!line) continue;
    const lineWithoutNewline = line.endsWith('\n') ? line.slice(0, -1) : line;
    const fenceMatch = lineWithoutNewline.match(/^ {0,3}(`{3,}|~{3,})/);

    if (fence) {
      appendMarkdownRegion(regions, true, line);
      const closeMatch = lineWithoutNewline.match(/^ {0,3}(`+|~+)\s*$/);
      if (
        closeMatch &&
        closeMatch[1][0] === fence.char &&
        closeMatch[1].length >= fence.length
      ) {
        fence = null;
      }
      continue;
    }

    if (fenceMatch) {
      fence = { char: fenceMatch[1][0], length: fenceMatch[1].length };
      appendMarkdownRegion(regions, true, line);
      continue;
    }

    appendMarkdownRegion(
      regions,
      /^(?: {4,}|\t)/.test(lineWithoutNewline),
      line,
    );
  }

  return regions;
}

function findClosingBacktickRun(
  content: string,
  startAt: number,
  delimiterLength: number,
): number {
  for (let index = startAt; index < content.length; index++) {
    if (content[index] !== '`') continue;
    let runEnd = index + 1;
    while (content[runEnd] === '`') runEnd++;
    if (runEnd - index === delimiterLength) return runEnd;
    index = runEnd - 1;
  }
  return -1;
}

function splitAroundInlineCode(content: string): MarkdownRegion[] {
  const regions: MarkdownRegion[] = [];
  let proseStart = 0;

  for (let index = 0; index < content.length; index++) {
    if (content[index] !== '`') continue;
    let delimiterEnd = index + 1;
    while (content[delimiterEnd] === '`') delimiterEnd++;
    const closeEnd = findClosingBacktickRun(
      content,
      delimiterEnd,
      delimiterEnd - index,
    );
    if (closeEnd === -1) {
      index = delimiterEnd - 1;
      continue;
    }

    appendMarkdownRegion(regions, false, content.slice(proseStart, index));
    appendMarkdownRegion(regions, true, content.slice(index, closeEnd));
    proseStart = closeEnd;
    index = closeEnd - 1;
  }

  appendMarkdownRegion(regions, false, content.slice(proseStart));
  return regions;
}

/**
 * Applies a text transform only to Markdown prose, preserving fenced,
 * indented, and inline code byte-for-byte.
 */
export function transformMarkdownProse(
  content: string,
  transform: (value: string) => string,
): string {
  const regions = splitAroundFencedAndIndentedCode(content).flatMap(region =>
    region.code ? [region] : splitAroundInlineCode(region.value),
  );
  let placeholderPrefix = '\uE000verdent-markdown-code-';
  while (content.includes(placeholderPrefix)) placeholderPrefix += '_';

  const protectedRegions: string[] = [];
  const maskedContent = regions
    .map(region => {
      if (!region.code) return region.value;
      const index = protectedRegions.push(region.value) - 1;
      return `${placeholderPrefix}${index}\uE001`;
    })
    .join('');

  let transformed = transform(maskedContent);
  protectedRegions.forEach((value, index) => {
    // Restore via a replacer function. A string replacement would interpret
    // the dollar sequences $&, $', $$ and $backtick inside the code region as
    // replacement patterns, which corrupts the output and can splice the
    // surrounding text back in until the result exceeds the max string length.
    transformed = transformed.replaceAll(
      `${placeholderPrefix}${index}\uE001`,
      () => value,
    );
  });
  return transformed;
}
