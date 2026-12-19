import { describe, expect, it } from 'vitest';

import { extractMarkdownCodeLanguage } from './markdownCodeLanguage';

describe('extractMarkdownCodeLanguage', () => {
  it.each(['objective-c', 'c++', 'c#', 'tsx'])(
    'preserves the complete %s language identifier',
    language => {
      expect(
        extractMarkdownCodeLanguage(`highlighted language-${language}`),
      ).toBe(language);
    },
  );
});
