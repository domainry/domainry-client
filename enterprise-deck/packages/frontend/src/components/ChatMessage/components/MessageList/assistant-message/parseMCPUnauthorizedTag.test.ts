import { describe, expect, it } from 'vitest';

import {
  hasMCPUnauthorizedTag,
  parseMCPUnauthorizedSegments,
  replaceMCPUnauthorizedTags,
} from './parseMCPUnauthorizedTag';

describe('hasMCPUnauthorizedTag', () => {
  it('returns true for complete tags', () => {
    const text = 'hello <mcp-unauthorized server_name="linear">body</mcp-unauthorized> world';
    expect(hasMCPUnauthorizedTag(text)).toBe(true);
  });

  it('returns false when no tag present', () => {
    expect(hasMCPUnauthorizedTag('just plain text')).toBe(false);
  });

  it('returns false for incomplete tag', () => {
    expect(hasMCPUnauthorizedTag('hello <mcp-unauthorized server_name="linear"')).toBe(false);
  });
});

describe('parseMCPUnauthorizedSegments', () => {
  it('splits text around a single tag', () => {
    const text = 'before <mcp-unauthorized server_name="linear">authorize</mcp-unauthorized> after';
    const segments = parseMCPUnauthorizedSegments(text, false);
    expect(segments).toEqual([
      { type: 'text', content: 'before ' },
      { type: 'mcp-unauthorized', serverName: 'linear' },
      { type: 'text', content: ' after' },
    ]);
  });

  it('truncates trailing partial tag during streaming', () => {
    const text = 'hello <mcp-unauthorized server_name="linear"';
    const segments = parseMCPUnauthorizedSegments(text, true);
    expect(segments).toEqual([{ type: 'text', content: 'hello ' }]);
  });
});

describe('replaceMCPUnauthorizedTags', () => {
  const replacer = (name: string) => `[${name} not authorized]`;

  it('replaces a single complete tag', () => {
    const text =
      'before <mcp-unauthorized server_name="linear">authorize linear</mcp-unauthorized> after';
    expect(replaceMCPUnauthorizedTags(text, replacer)).toBe('before [linear not authorized] after');
  });

  it('replaces multiple tags', () => {
    const text =
      '<mcp-unauthorized server_name="a">x</mcp-unauthorized> mid <mcp-unauthorized server_name="b">y</mcp-unauthorized>';
    expect(replaceMCPUnauthorizedTags(text, replacer)).toBe(
      '[a not authorized] mid [b not authorized]',
    );
  });

  it('returns original text when no tags present', () => {
    expect(replaceMCPUnauthorizedTags('no tags here', replacer)).toBe('no tags here');
  });

  it('truncates trailing partial tag during streaming', () => {
    const text =
      'done <mcp-unauthorized server_name="linear">ok</mcp-unauthorized> and <mcp-unauthorized server_name="figma"';
    expect(replaceMCPUnauthorizedTags(text, replacer, true)).toBe(
      'done [linear not authorized] and ',
    );
  });

  it('handles tag with extra attributes', () => {
    const text = '<mcp-unauthorized server_name="slack" foo="bar">body</mcp-unauthorized>';
    expect(replaceMCPUnauthorizedTags(text, replacer)).toBe('[slack not authorized]');
  });

  it('handles multiline content inside tag', () => {
    const text = '<mcp-unauthorized server_name="gh">line1\nline2</mcp-unauthorized>';
    expect(replaceMCPUnauthorizedTags(text, replacer)).toBe('[gh not authorized]');
  });
});
