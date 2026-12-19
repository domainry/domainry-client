import {
  type KnowledgeSelectionReference,
  type KnowledgeScopeReference,
  parseKnowledgeScopeReference,
  parseKnowledgeSelectionReference,
} from '@verdent/shared';

export function encodeKnowledgeReference(reference: KnowledgeSelectionReference): string {
  return JSON.stringify(reference);
}

export function encodeKnowledgeScopeReference(reference: KnowledgeScopeReference): string {
  return JSON.stringify(reference);
}

export function decodeKnowledgeScopeReference(value: unknown): KnowledgeScopeReference | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  try {
    return parseKnowledgeScopeReference(JSON.parse(value));
  } catch {
    return null;
  }
}

export function decodeKnowledgeReference(value: unknown): KnowledgeSelectionReference | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  try {
    return parseKnowledgeSelectionReference(JSON.parse(value));
  } catch {
    return null;
  }
}

export function getKnowledgeQuoteSummary(reference: KnowledgeSelectionReference): string {
  return reference.quote.replace(/\s+/g, ' ').trim().slice(0, 160);
}

