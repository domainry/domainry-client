import { FileIcon } from '@/components/FileIcon';
import { markdownComponents } from '@/components/MarkdownComponents';
import { t } from '@lingui/core/macro';
import { Checkbox, ShinyText } from '@verdent/design/v2';
import React from 'react';
import { MemoizedMarkdown } from '../../../assistant-message/StreamingMarkdown';
import {
  FileLocationBadge,
  IssueContent,
  IssueDescription,
  IssueHeader,
  IssueItem,
  IssueListSection,
  IssueSeverityLabel,
  IssueTitleRow,
  LintCheckLine,
  ResultSection,
  SeverityBadge,
  SummaryText,
} from '../AgentToolV2.styles';

export type Severity = 'P0' | 'P1' | 'P2';

export interface CodeReviewIssue {
  id: string;
  severity: Severity;
  title: string;
  description: string;
  file: string;
  filePath: string;
  lineRange: string;
  confidenceScore: number;
}

export interface SeverityCounts {
  P0: number;
  P1: number;
  P2: number;
}

export interface CodeReviewResultProps {
  isGenerating: boolean;
  summary: string;
  issues: CodeReviewIssue[];
  severityCounts: SeverityCounts;
  checkedIds: Set<string>;
  isFixDone: boolean;
  onToggleCheck: (id: string) => void;
  onFileLocationClick: (filePath: string, lineRange: string) => void;
}

export const CodeReviewResult: React.FC<CodeReviewResultProps> = React.memo(
  ({
    isGenerating,
    summary,
    issues,
    severityCounts,
    checkedIds,
    isFixDone,
    onToggleCheck,
    onFileLocationClick,
  }) => {
    if (isGenerating) {
      return (
        <ResultSection>
          <SummaryText>
            <ShinyText animated steps={26} className='text-[12px]'>
              {t`Generating review results…`}
            </ShinyText>
          </SummaryText>
        </ResultSection>
      );
    }

    const hasSeverity = severityCounts.P0 > 0 || severityCounts.P1 > 0 || severityCounts.P2 > 0;

    return (
      <ResultSection>
        {summary && (
          <SummaryText>
            <p style={{ margin: 0 }}>{summary}</p>
            {hasSeverity && (
              <LintCheckLine>
                {t`Lint Check`}：
                {severityCounts.P0 > 0 && (
                  <>
                    <SeverityBadge severity='P0'>P0</SeverityBadge>
                    <span>: {severityCounts.P0} </span>
                  </>
                )}
                {severityCounts.P1 > 0 && (
                  <>
                    <SeverityBadge severity='P1'>P1</SeverityBadge>
                    <span>: {severityCounts.P1} </span>
                  </>
                )}
                {severityCounts.P2 > 0 && (
                  <>
                    <SeverityBadge severity='P2'>P2</SeverityBadge>
                    <span>: {severityCounts.P2}</span>
                  </>
                )}
              </LintCheckLine>
            )}
          </SummaryText>
        )}

        {issues.length > 0 && (
          <IssueListSection>
            {issues.map(issue => {
              const hasFileInfo = issue.file || issue.filePath;
              const hasDescription = issue.description;

              return (
                <IssueItem key={issue.id}>
                  <IssueHeader>
                    <div className='p-[1px] h-[18px] flex items-center'>
                      <Checkbox
                        size='xs'
                        isSelected={checkedIds.has(issue.id)}
                        isDisabled={isFixDone}
                        onValueChange={() => onToggleCheck(issue.id)}
                      />
                    </div>
                    <IssueContent>
                      <IssueTitleRow>
                        <IssueSeverityLabel severity={issue.severity}>
                          {issue.severity}:
                        </IssueSeverityLabel>
                        {hasFileInfo ? (
                          <FileLocationBadge
                            onClick={() => onFileLocationClick(issue.filePath, issue.lineRange)}
                            style={{ cursor: 'pointer' }}
                          >
                            <FileIcon path={issue.filePath} isDirectory={false} size={12} />
                            {issue.file}
                            {issue.lineRange && ` (${issue.lineRange})`}
                          </FileLocationBadge>
                        ) : (
                          <span className='text-xs text-foreground'>{issue.title}</span>
                        )}
                      </IssueTitleRow>
                      {hasDescription && (
                        <IssueDescription>
                          <MemoizedMarkdown
                            content={issue.description}
                            components={markdownComponents}
                          />
                        </IssueDescription>
                      )}
                    </IssueContent>
                  </IssueHeader>
                </IssueItem>
              );
            })}
          </IssueListSection>
        )}
      </ResultSection>
    );
  },
);

CodeReviewResult.displayName = 'CodeReviewResult';
