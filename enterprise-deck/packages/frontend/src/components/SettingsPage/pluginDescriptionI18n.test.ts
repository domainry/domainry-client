import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { MessageDescriptor } from '@lingui/core';
import { describe, expect, it } from 'vitest';
import { getPluginDescription, PLUGIN_DESCRIPTION_I18N } from './pluginDescriptionI18n';

interface ResearchRecord {
  id: string;
  finalDescription: string;
  composioUrl: string;
  representativeTools: string[];
  notes?: string;
}

const researchPath = resolve(
  process.cwd(),
  '../../docs/research/composio-toolkit-description-sources.jsonl',
);

function loadResearchRecords(): ResearchRecord[] {
  return readFileSync(researchPath, 'utf8')
    .trim()
    .split('\n')
    .map(line => JSON.parse(line) as ResearchRecord);
}

describe('plugin descriptions', () => {
  it('covers the researched 1,047-toolkit snapshot exactly', () => {
    const records = loadResearchRecords();

    expect(records).toHaveLength(1047);
    expect(new Set(records.map(record => record.id)).size).toBe(1047);
    expect(Object.keys(PLUGIN_DESCRIPTION_I18N).sort()).toEqual(
      records.map(record => record.id).sort(),
    );
  });

  it('keeps source copy and evidence valid', () => {
    for (const record of loadResearchRecords()) {
      const descriptor = PLUGIN_DESCRIPTION_I18N[record.id];
      expect(descriptor.message).toBe(record.finalDescription);
      expect(record.composioUrl).toBe(`https://docs.composio.dev/toolkits/${record.id}`);
      expect(record.representativeTools.length).toBeGreaterThan(0);
      expect(record.finalDescription).toMatch(/[.!?]$/);
      const wordCount = record.finalDescription.trim().split(/\s+/).length;
      if (wordCount < 6 || wordCount > 14) expect(record.notes).toBeTruthy();
    }
  });

  it('resolves a mapped Lingui descriptor', () => {
    const seen: MessageDescriptor[] = [];
    const result = getPluginDescription(
      { id: 'gmail', description: 'API copy' },
      {
        _: descriptor => {
          seen.push(descriptor);
          return descriptor.message ?? '';
        },
      },
    );

    expect(result).toBe('Draft, search, send, and organize emails and threads.');
    expect(seen[0]?.id).toBe('plugin.description.gmail');
  });

  it('falls back to API copy for a future toolkit', () => {
    expect(
      getPluginDescription(
        { id: 'future_toolkit', description: 'Future API description' },
        { _: () => 'unexpected' },
      ),
    ).toBe('Future API description');
  });
});
