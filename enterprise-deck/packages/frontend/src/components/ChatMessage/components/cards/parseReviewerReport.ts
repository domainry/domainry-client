import type { CodeReviewIssue, Severity } from '../MessageList/tools/code_review_agent/components';

export interface ParsedReviewerReport {
  summary: string;
  issues: CodeReviewIssue[];
}

const SEVERITY_HEADING_PATTERN = /^###\s+P([0-3])(?:\s*[-–—]\s*.*)?\s*$/gm;
const ISSUE_HEADING_PATTERN = /^####\s+(.+?)\s*$/gm;

type FieldLabel = string | readonly string[];

function stripInlineMarkdown(value: string): string {
  return value
    .trim()
    .replace(/^`(.*)`$/, '$1')
    .replace(/^\[(.+?)\]\s*/, '');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toLabelPattern(label: FieldLabel): string {
  const labels = typeof label === 'string' ? [label] : label;
  return labels.map(escapeRegExp).join('|');
}

function readField(block: string, label: FieldLabel): string {
  const labelPattern = toLabelPattern(label);
  const match = block.match(
    new RegExp(
      `^\\s*(?:[-*]\\s*)?\\*\\*(?:${labelPattern})\\*\\*\\s*[:：]\\s*(.+)$`,
      'm',
    ),
  );
  return match ? stripInlineMarkdown(match[1]) : '';
}

function readParagraphField(block: string, label: FieldLabel): string {
  const labelPattern = toLabelPattern(label);
  const match = block.match(
    new RegExp(
      `^\\s*\\*\\*(?:${labelPattern})\\*\\*\\s*[:：]\\s*([\\s\\S]*?)(?=\\n\\s*(?:[-*]\\s*)?\\*\\*[^*\\n]+\\*\\*\\s*[:：]|\\n\\s*---\\s*$|$)`,
      'm',
    ),
  );
  return match?.[1]?.trim() ?? '';
}

function toSeverity(priority: number): Severity {
  if (priority === 0) return 'P0';
  if (priority === 1) return 'P1';
  return 'P2';
}

function parseLineRange(value: string): string {
  const match = value.match(/(\d+)(?:\s*[-–—]\s*(\d+))?/);
  if (!match) return '';
  return match[2] ? `${match[1]}-${match[2]}` : match[1];
}

function parseConfidence(value: string): number {
  const confidence = Number.parseFloat(value);
  return Number.isFinite(confidence) ? confidence : 0;
}

function parseSummary(report: string): string {
  const explanation = readParagraphField(report, ['Explanation', '说明']);
  if (explanation) return explanation;

  return readParagraphField(report, ['Intent', '意图']);
}

export function isReviewerReportText(text: string): boolean {
  return (
    text.includes('# Code Review Report') ||
    text.includes('## Findings') ||
    text.includes('# 代码审查报告') ||
    text.includes('## 问题列表')
  );
}

export function parseReviewerReport(report: string): ParsedReviewerReport {
  const normalizedReport = report.replace(/\r\n?/g, '\n');
  const severityHeadings = [...normalizedReport.matchAll(SEVERITY_HEADING_PATTERN)];
  const issues: CodeReviewIssue[] = [];

  severityHeadings.forEach((severityHeading, severityIndex) => {
    const sectionStart = (severityHeading.index ?? 0) + severityHeading[0].length;
    const sectionEnd =
      severityHeadings[severityIndex + 1]?.index ?? normalizedReport.length;
    const section = normalizedReport.slice(sectionStart, sectionEnd);
    const issueHeadings = [...section.matchAll(ISSUE_HEADING_PATTERN)];
    const sectionPriority = Number.parseInt(severityHeading[1], 10);

    issueHeadings.forEach((issueHeading, issueIndex) => {
      const issueStart = (issueHeading.index ?? 0) + issueHeading[0].length;
      const issueEnd = issueHeadings[issueIndex + 1]?.index ?? section.length;
      const block = section.slice(issueStart, issueEnd);
      const explicitPriority = readField(block, ['Priority', '优先级']).match(/P([0-3])/i);
      const priority = explicitPriority
        ? Number.parseInt(explicitPriority[1], 10)
        : sectionPriority;
      const filePath = readField(block, ['File', '文件']);
      const description = readParagraphField(block, ['Description', '描述']);
      const recommendation = readParagraphField(block, [
        'Recommendation',
        '修复建议',
        '建议',
      ]);
      const body = [
        description,
        recommendation ? `**Recommendation:** ${recommendation}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      if (!body) return;

      issues.push({
        id: `reviewer-report-finding-${issues.length}`,
        severity: toSeverity(priority),
        title: stripInlineMarkdown(issueHeading[1]),
        description: body,
        file: filePath.split(/[\\/]/).pop() ?? filePath,
        filePath,
        lineRange: parseLineRange(readField(block, ['Lines', '行号', '行数'])),
        confidenceScore: parseConfidence(readField(block, ['Confidence', '置信度'])),
      });
    });
  });

  return {
    summary: parseSummary(normalizedReport),
    issues,
  };
}
