import { describe, expect, it } from 'vitest';

import {
  explainSearchPattern,
  formatSearchPatternDescription,
  SearchPatternIntent,
} from './searchPatternExplain';

describe('explainSearchPattern', () => {
  it.each([
    ['LocalProfileService', SearchPatternIntent.Literal, ['LocalProfileService']],
    ['foo\\.bar', SearchPatternIntent.Literal, ['foo.bar']],
    ['foo|bar', SearchPatternIntent.AnyOf, ['foo', 'bar']],
    ['^(foo|bar)$', SearchPatternIntent.ExactAny, ['foo', 'bar']],
    ['^ready$', SearchPatternIntent.Exact, ['ready']],
    ['^export', SearchPatternIntent.StartsWith, ['export']],
    ['^(GET|POST)', SearchPatternIntent.StartsWithAny, ['GET', 'POST']],
    ['Controller$', SearchPatternIntent.EndsWith, ['Controller']],
    ['(Service|Controller)$', SearchPatternIntent.EndsWithAny, ['Service', 'Controller']],
    ['\\buser\\b', SearchPatternIntent.WholeWord, ['user']],
    ['first.*second', SearchPatternIntent.Ordered, ['first', 'second']],
    ['\\.(?:ts|tsx)$', SearchPatternIntent.EndsWithAny, ['.ts', '.tsx']],
  ])('turns %s into a structural explanation', (pattern, intent, terms) => {
    expect(explainSearchPattern(pattern, 'regex')).toEqual({ intent, terms });
  });

  it.each([
    ['TODO|FIXME', SearchPatternIntent.TaskMarker],
    ['(?:class|interface|type)\\s+\\w+', SearchPatternIntent.TypeDeclaration],
    ['function\\s+\\w+', SearchPatternIntent.FunctionDeclaration],
    ['sqliteTable\\(', SearchPatternIntent.FunctionUsage],
    ['\\bsqliteTable\\s*\\(', SearchPatternIntent.FunctionUsage],
    ['(?:sqliteTable|pgTable)\\(', SearchPatternIntent.FunctionUsage],
    ['import\\s+.*from', SearchPatternIntent.ImportStatement],
    [
      '^    [A-Za-z][A-Za-z0-9]*: t\\.router|^    [A-Za-z][A-Za-z0-9]*: p\\.',
      SearchPatternIntent.ApiRouteDefinition,
    ],
    ['describe\\s*\\(', SearchPatternIntent.TestDefinition],
    ['throw\\s+new\\s+Error', SearchPatternIntent.ErrorHandling],
    ['console\\.(log|warn)', SearchPatternIntent.ConsoleOutput],
    ['https?://[^\\s]+', SearchPatternIntent.WebAddress],
    ['[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+', SearchPatternIntent.EmailAddress],
    [
      '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}',
      SearchPatternIntent.Uuid,
    ],
    ['\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}', SearchPatternIntent.IpAddress],
    ['\\d{4}-\\d{2}-\\d{2}', SearchPatternIntent.DateValue],
    ['#[0-9a-fA-F]{6}', SearchPatternIntent.ColorValue],
    ['^\\d+$', SearchPatternIntent.NumberValue],
    ['^\\s*$', SearchPatternIntent.EmptyLine],
  ])('recognizes the common intent of %s', (pattern, intent) => {
    expect(explainSearchPattern(pattern, 'regex').intent).toBe(intent);
  });

  it('removes call punctuation from function usage labels', () => {
    expect(explainSearchPattern('sqliteTable\\(', 'regex')).toEqual({
      intent: SearchPatternIntent.FunctionUsage,
      terms: ['sqliteTable'],
    });
    expect(
      formatSearchPatternDescription(
        explainSearchPattern('sqliteTable\\(', 'regex'),
        'en',
      ),
    ).toBe('uses of the function “sqliteTable”');
  });

  it.each([
    ['*.ts', SearchPatternIntent.FileExtension, ['.ts']],
    ['**/*.{ts,tsx}', SearchPatternIntent.FileExtension, ['.ts', '.tsx']],
    ['README*', SearchPatternIntent.FileNameStartsWith, ['README']],
    ['*config.json', SearchPatternIntent.FileNameEndsWith, ['config.json']],
    ['package.json', SearchPatternIntent.FileName, ['package.json']],
    ['src/**/[A-Z]*.tsx', SearchPatternIntent.RelatedFiles, []],
  ])('explains the file pattern %s', (pattern, intent, terms) => {
    expect(explainSearchPattern(pattern, 'glob')).toEqual({ intent, terms });
  });

  it.each([
    undefined,
    '',
    '[A-Z]{3}',
    '[unterminated',
    'foo\\',
    '(?=.{8,})(?=.*\\d)(?=.*[A-Z])',
  ])(
    'falls back without exposing an unhelpful pattern: %s',
    pattern => {
      const result = explainSearchPattern(pattern, 'regex');
      const description = formatSearchPatternDescription(result, 'en');

      expect([
        SearchPatternIntent.RelatedContent,
        SearchPatternIntent.Keywords,
      ]).toContain(result.intent);
      if (result.intent === SearchPatternIntent.RelatedContent && pattern) {
        expect(description).not.toContain(pattern);
      }
    },
  );

  it('limits extracted hints so a complex expression stays readable', () => {
    const result = explainSearchPattern('alpha.*beta.*gamma.*delta.*epsilon', 'regex');

    expect(result.terms).toHaveLength(4);
  });

  it('removes lookaround syntax from keyword hints', () => {
    const result = explainSearchPattern('(?<=foo)\\w+(?=bar)', 'regex');

    expect(result).toEqual({
      intent: SearchPatternIntent.Keywords,
      terms: ['foo', 'bar'],
    });
  });

  it('does not expose one-character punctuation fragments as keywords', () => {
    expect(explainSearchPattern('(?:p\\.)+', 'regex')).toEqual({
      intent: SearchPatternIntent.RelatedContent,
      terms: [],
    });
  });
});
