import { describe, it, expect } from 'vitest';
import { sanitizeFileName, formatPlanFileName, formatLegacyPlanFileName } from '../planFileName.js';
import { isBinaryExtension, isBinaryContent, isBinaryFile } from '../binaryDetection.js';

describe('sanitizeFileName', () => {
  it('replaces forbidden characters with underscore', () => {
    expect(sanitizeFileName('file/name:test')).toBe('file_name_test');
  });

  it('replaces whitespace with underscore', () => {
    expect(sanitizeFileName('hello world  test')).toBe('hello_world_test');
  });

  it('truncates to maxLength', () => {
    const long = 'a'.repeat(100);
    expect(sanitizeFileName(long, 10)).toBe('a'.repeat(10));
  });

  it('uses default maxLength of 50', () => {
    const long = 'a'.repeat(100);
    expect(sanitizeFileName(long)).toBe('a'.repeat(50));
  });

  it('handles all forbidden chars: /\\:*?"<>|', () => {
    expect(sanitizeFileName('a/b\\c:d*e?f"g<h>i|j')).toBe('a_b_c_d_e_f_g_h_i_j');
  });
});

describe('formatPlanFileName', () => {
  it('formats correctly', () => {
    expect(formatPlanFileName('sess1', 'req1', 'my_plan')).toBe('sess1-req1-my_plan.md');
  });
});

describe('formatLegacyPlanFileName', () => {
  it('formats with title', () => {
    expect(formatLegacyPlanFileName('sess1', 'req1', 'my plan')).toBe('sess1-req1-my plan.md');
  });

  it('falls back to "plan" when title is empty', () => {
    expect(formatLegacyPlanFileName('sess1', 'req1', '')).toBe('sess1-req1-plan.md');
  });
});

describe('isBinaryExtension', () => {
  it('detects common binary extensions', () => {
    expect(isBinaryExtension('image.png')).toBe(true);
    expect(isBinaryExtension('archive.zip')).toBe(true);
    expect(isBinaryExtension('video.mp4')).toBe(true);
    expect(isBinaryExtension('font.woff2')).toBe(true);
    expect(isBinaryExtension('app.exe')).toBe(true);
    expect(isBinaryExtension('data.sqlite3')).toBe(true);
  });

  it('rejects text file extensions', () => {
    expect(isBinaryExtension('code.ts')).toBe(false);
    expect(isBinaryExtension('readme.md')).toBe(false);
    expect(isBinaryExtension('config.json')).toBe(false);
  });

  it('is case-insensitive via toLowerCase', () => {
    expect(isBinaryExtension('image.PNG')).toBe(true);
    expect(isBinaryExtension('archive.ZIP')).toBe(true);
  });

  it('returns false for no extension', () => {
    expect(isBinaryExtension('Makefile')).toBe(false);
  });
});

describe('isBinaryContent', () => {
  it('detects null bytes', () => {
    expect(isBinaryContent('hello\0world')).toBe(true);
  });

  it('returns false for normal text', () => {
    expect(isBinaryContent('hello world')).toBe(false);
  });

  it('only checks first 4100 bytes', () => {
    const content = `${'a'.repeat(4200)}\0`;
    expect(isBinaryContent(content)).toBe(false);
  });
});

describe('isBinaryFile', () => {
  it('returns true for binary extension', () => {
    expect(isBinaryFile('image.png')).toBe(true);
  });

  it('returns true for binary content', () => {
    expect(isBinaryFile('unknown.dat', 'hello\0world')).toBe(true);
  });

  it('returns false for text file with text content', () => {
    expect(isBinaryFile('code.ts', 'const x = 1;')).toBe(false);
  });
});
