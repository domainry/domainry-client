interface ParagraphContent {
  type: 'paragraph';
  content: Array<{ type: 'text'; text: string }> | [];
}

export function splitTextToParagraphs(text: string): ParagraphContent[] {
  const normalized = text.replace(/\u00A0/g, ' ');
  const lines = normalized.split(/\r\n|\r|\n/);
  return lines.map(line => ({
    type: 'paragraph' as const,
    content: line ? [{ type: 'text' as const, text: line }] : [],
  }));
}
