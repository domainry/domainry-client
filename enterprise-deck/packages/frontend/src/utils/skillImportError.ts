import { t } from '@lingui/core/macro';
// Import failures currently cross the Core-to-UI boundary as strings. Keep this
// duplicate check shared so every import entry point gives the same upgrade guidance.

export function translateDuplicateSkillImportError(error: string): string | undefined {
  if (!error.startsWith("Skill '") || !error.endsWith("' already exists")) {
    return undefined;
  }

  return t`This skill already exists and cannot be imported again.
To update it, delete the existing skill and import the new version again.`;
}
