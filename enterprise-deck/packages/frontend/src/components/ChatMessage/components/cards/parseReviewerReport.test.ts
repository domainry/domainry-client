import { describe, expect, it } from 'vitest';
import { isReviewerReportText, parseReviewerReport } from './parseReviewerReport';

describe('parseReviewerReport', () => {
  it('restores selectable findings from a completed reviewer report', () => {
    const report = `# Code Review Report

## Overall Verdict

**Correctness**: \`patch is incorrect\`

**Explanation**: Two issues still need fixes.

**Confidence**: 0.94

## Findings

### P1 - Urgent

#### [logic_error] Keep the configured fallback
- **File**: \`packages/app/src/config.ts\`
- **Lines**: 42-45
- **Priority**: P1
- **Confidence**: 0.95

**Description**: The fallback is overwritten before it can be used.

**Recommendation**: Preserve the configured value.

---

### P2 - Normal

#### [validation] Validate the input
- **File**: \`packages/app/src/input.ts\`
- **Lines**: 8
- **Confidence**: 0.82

**Description**: Empty input reaches the parser.

**Recommendation**: Return early for empty input.

---

### P3 - Low

No issues.`;

    const parsed = parseReviewerReport(report);

    expect(parsed.summary).toBe('Two issues still need fixes.');
    expect(parsed.issues).toEqual([
      {
        id: 'reviewer-report-finding-0',
        severity: 'P1',
        title: 'Keep the configured fallback',
        description:
          'The fallback is overwritten before it can be used.\n\n**Recommendation:** Preserve the configured value.',
        file: 'config.ts',
        filePath: 'packages/app/src/config.ts',
        lineRange: '42-45',
        confidenceScore: 0.95,
      },
      {
        id: 'reviewer-report-finding-1',
        severity: 'P2',
        title: 'Validate the input',
        description:
          'Empty input reaches the parser.\n\n**Recommendation:** Return early for empty input.',
        file: 'input.ts',
        filePath: 'packages/app/src/input.ts',
        lineRange: '8',
        confidenceScore: 0.82,
      },
    ]);
  });

  it('keeps the report readable when it has no findings', () => {
    const report = `# Code Review Report

## Change Summary

**Intent**: Keep the UI stable.

**Scope**: Review card.

## Findings

No issues found.`;

    expect(parseReviewerReport(report)).toEqual({
      summary: 'Keep the UI stable.',
      issues: [],
    });
  });

  it('restores fix actions from a Chinese reviewer report', () => {
    const report = `# 代码审查报告

## 总体结论

**说明**：仍有两个问题需要修复。

**置信度**：0.95

## 问题列表

### P1 - 紧急

#### [maintainability] 缺少 .gitignore 文件

- **文件**：package.json
- **行号**：1–5
- **优先级**：P1
- **置信度**：1.0

**描述**：构建产物可能被意外提交。

**修复建议**：添加标准的 .gitignore 文件。

---

### P2 — 普通

#### [accessibility] 菜单缺少展开状态

- **文件**：src/sections/Navbar.tsx
- **行号**：40–42
- **置信度**：0.9

**描述**：屏幕阅读器无法感知菜单状态。

**建议**：添加 aria-expanded 属性。

---`;

    expect(isReviewerReportText(report)).toBe(true);
    expect(parseReviewerReport(report)).toEqual({
      summary: '仍有两个问题需要修复。',
      issues: [
        {
          id: 'reviewer-report-finding-0',
          severity: 'P1',
          title: '缺少 .gitignore 文件',
          description:
            '构建产物可能被意外提交。\n\n**Recommendation:** 添加标准的 .gitignore 文件。',
          file: 'package.json',
          filePath: 'package.json',
          lineRange: '1-5',
          confidenceScore: 1,
        },
        {
          id: 'reviewer-report-finding-1',
          severity: 'P2',
          title: '菜单缺少展开状态',
          description:
            '屏幕阅读器无法感知菜单状态。\n\n**Recommendation:** 添加 aria-expanded 属性。',
          file: 'Navbar.tsx',
          filePath: 'src/sections/Navbar.tsx',
          lineRange: '40-42',
          confidenceScore: 0.9,
        },
      ],
    });
  });
});
