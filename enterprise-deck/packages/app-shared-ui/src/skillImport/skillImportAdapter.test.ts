import type { BatchImportResult } from '@verdent/shared';
import { describe, expect, it, vi } from 'vitest';
import { importSelectedSkills, registerSkillImportAdapter } from './skillImportAdapter';

const successResult: BatchImportResult = { total: 1, success: 1, failed: [] };

describe('skillImportAdapter', () => {
  it('uses the latest registered product adapter', async () => {
    const firstAdapter = vi.fn().mockResolvedValue(null);
    const secondAdapter = vi.fn().mockResolvedValue(successResult);
    const disposeFirst = registerSkillImportAdapter(firstAdapter);
    const disposeSecond = registerSkillImportAdapter(secondAdapter);
    const importPaths = vi.fn();

    try {
      await expect(importSelectedSkills(importPaths)).resolves.toEqual(successResult);
      expect(secondAdapter).toHaveBeenCalledWith(importPaths);
      expect(firstAdapter).not.toHaveBeenCalled();
    } finally {
      disposeSecond();
      disposeFirst();
    }
  });

  it('keeps the active adapter registered during out-of-order cleanup', async () => {
    const firstAdapter = vi.fn().mockResolvedValue(successResult);
    const secondAdapter = vi.fn().mockResolvedValue(null);
    const disposeFirst = registerSkillImportAdapter(firstAdapter);
    const disposeSecond = registerSkillImportAdapter(secondAdapter);
    const importPaths = vi.fn();

    disposeFirst();
    try {
      await expect(importSelectedSkills(importPaths)).resolves.toBeNull();
      expect(secondAdapter).toHaveBeenCalledWith(importPaths);
    } finally {
      disposeSecond();
    }

    expect(() => importSelectedSkills(importPaths)).toThrow(
      'Skill import adapter is not registered',
    );
  });
});
