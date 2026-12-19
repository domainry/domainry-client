import { describe, expect, it, vi } from 'vitest';

vi.mock('@lingui/core/macro', () => ({
  plural: vi.fn(),
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
      '',
    ),
}));

import { translateDuplicateSkillImportError } from './skillImportError';

describe('translateDuplicateSkillImportError', () => {
  it('explains how to update an already-installed skill', () => {
    expect(translateDuplicateSkillImportError("Skill 'release-notes' already exists")).toBe(
      'This skill already exists and cannot be imported again.\n' +
        'To update it, delete the existing skill and import the new version again.',
    );
  });

  it('leaves other import errors unchanged for the caller', () => {
    expect(translateDuplicateSkillImportError('SKILL.md not found in the ZIP file')).toBeUndefined();
  });
});
