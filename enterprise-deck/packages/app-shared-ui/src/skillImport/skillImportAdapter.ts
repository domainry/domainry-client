import type { BatchImportResult } from '@verdent/shared';

export type SkillPathImporter = (sourcePaths: string[]) => Promise<BatchImportResult>;
export type SkillImportAdapter = (
  importPaths: SkillPathImporter,
) => Promise<BatchImportResult | null>;

interface SkillImportAdapterRegistration {
  adapter: SkillImportAdapter;
}

const registrations: SkillImportAdapterRegistration[] = [];

export function registerSkillImportAdapter(adapter: SkillImportAdapter): () => void {
  const registration = { adapter };
  registrations.push(registration);

  return () => {
    const index = registrations.indexOf(registration);
    if (index !== -1) registrations.splice(index, 1);
  };
}

export function importSelectedSkills(
  importPaths: SkillPathImporter,
): Promise<BatchImportResult | null> {
  const registration = registrations.at(-1);
  if (!registration) {
    throw new Error('Skill import adapter is not registered');
  }
  return registration.adapter(importPaths);
}
