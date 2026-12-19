import { describe, expect, it } from 'vitest';

import {
  parseRoleNameFromSoul,
  removeRoleNameFromSoul,
  upsertRoleNameInSoul,
} from '../soulIdentity.js';

describe('parseRoleNameFromSoul', () => {
  it('reads name from identity section', () => {
    const content = `## Identity\n\n- Name: Manager\n- Role: Assistant\n\n## Core Values\n`;

    expect(parseRoleNameFromSoul(content)).toBe('Manager');
  });

  it('returns undefined when identity section is missing', () => {
    expect(parseRoleNameFromSoul('## Core Values\n')).toBeUndefined();
  });

  it('returns undefined for empty name', () => {
    const content = `## Identity\n\n- Name:    \n`;

    expect(parseRoleNameFromSoul(content)).toBeUndefined();
  });
  it('reads name from legacy SOUL heading', () => {
    const content = `SOUL.md - Who You Are\n\n- Name: Manager\nYou're not a chatbot.\n`;

    expect(parseRoleNameFromSoul(content)).toBe('Manager');
  });
});

describe('upsertRoleNameInSoul', () => {
  it('updates existing name in identity section', () => {
    const content = `## Identity\n\n- Name: Manager\n- Role: Assistant\n`;

    expect(upsertRoleNameInSoul(content, 'Nova')).toBe(
      `## Identity\n\n- Name: Nova\n- Role: Assistant\n`,
    );
  });

  it('inserts name when identity section exists but name is missing', () => {
    const content = `## Identity\n\n- Role: Assistant\n\n## Core Values\n`;

    expect(upsertRoleNameInSoul(content, 'Nova')).toBe(
      `## Identity\n\n- Name: Nova\n\n- Role: Assistant\n\n## Core Values\n`,
    );
  });

  it('appends identity section when missing', () => {
    const content = `## Core Values\n\n- Be helpful\n`;

    expect(upsertRoleNameInSoul(content, 'Nova')).toBe(
      `## Core Values\n\n- Be helpful\n\n## Identity\n\n- Name: Nova\n`,
    );
  });
});

describe('removeRoleNameFromSoul', () => {
  it('removes existing name from identity section', () => {
    const content = `## Identity\n\n- Name: Manager\n- Role: Assistant\n`;

    expect(removeRoleNameFromSoul(content)).toBe(`## Identity\n\n- Role: Assistant\n`);
  });

  it('keeps content unchanged when name is missing', () => {
    const content = `## Identity\n\n- Role: Assistant\n`;

    expect(removeRoleNameFromSoul(content)).toBe(content);
  });
});
