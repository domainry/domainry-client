import { FileIcon } from '@/components/FileIcon';
import { createMarkdownComponents } from '@/components/MarkdownComponents';
import { t } from '@lingui/core/macro';
import { Checkbox, ShinyText } from '@verdent/design/v2';
import React from 'react';
import { MemoizedMarkdown } from '../../../assistant-message/StreamingMarkdown';
import {
  CODE_REVIEW_CHECKBOX_SIZE,
  FileLocationBadge,
  FILE_LOCATION_BADGE_LINK_CLASS_NAME,
  IssueCheckboxSlot,
  IssueContent,
  IssueDescription,
  IssueHeader,
  IssueItem,
  IssueListSection,
  IssueSeverityLabel,
  IssueTitleRow,
  LintCheckLine,
  ResultBody,
  ResultSection,
  SeverityBadge,
  SummaryText,
} from '../CodeReviewAgentTool.styles';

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
  summaryIsMarkdown?: boolean;
  constrainHeight?: boolean;
  maxHeight?: number;
  issues: CodeReviewIssue[];
  workStatus?: React.ReactNode;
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
    summaryIsMarkdown = false,
    constrainHeight = true,
    maxHeight = 400,
    issues,
    workStatus,
    severityCounts,
    checkedIds,
    isFixDone,
    onToggleCheck,
    onFileLocationClick,
  }) => {
    if (isGenerating) {
      return (
        <ResultSection
          $constrainHeight={constrainHeight}
          $maxHeight={maxHeight}
        >
          {workStatus}
          <ResultBody $constrainHeight={constrainHeight}>
            <SummaryText>
              <ShinyText animated steps={26} className='text-[14px]'>
                {t`Generating review results…`}
              </ShinyText>
            </SummaryText>
          </ResultBody>
        </ResultSection>
      );
    }

    const hasSeverity = severityCounts.P0 > 0 || severityCounts.P1 > 0 || severityCounts.P2 > 0;

    return (
      <ResultSection
        $constrainHeight={constrainHeight}
        $maxHeight={maxHeight}
      >
        {workStatus}
        <ResultBody $constrainHeight={constrainHeight}>
          {summary && (
            <SummaryText>
              {summaryIsMarkdown ? (
                <MemoizedMarkdown
                  content={summary}
                  components={createMarkdownComponents({ markdownSource: summary })}
                />
              ) : (
                <p style={{ margin: 0 }}>{summary}</p>
              )}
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
                      <IssueCheckboxSlot>
                        <Checkbox
                          size={CODE_REVIEW_CHECKBOX_SIZE}
                          isSelected={checkedIds.has(issue.id)}
                          isDisabled={isFixDone}
                          onValueChange={() => onToggleCheck(issue.id)}
                        />
                      </IssueCheckboxSlot>
                      <IssueContent>
                        <IssueTitleRow>
                          <IssueSeverityLabel severity={issue.severity}>
                            {issue.severity}:
                          </IssueSeverityLabel>
                          {hasFileInfo ? (
                            <FileLocationBadge
                              className={FILE_LOCATION_BADGE_LINK_CLASS_NAME}
                              onClick={() =>
                                onFileLocationClick(issue.filePath, issue.lineRange)
                              }
                              style={{ cursor: 'pointer' }}
                            >
                              <FileIcon
                                path={issue.filePath}
                                isDirectory={false}
                                size={16}
                              />
                              {issue.file}
                              {issue.lineRange && ` (${issue.lineRange})`}
                            </FileLocationBadge>
                          ) : (
                            <span className='text-[14px] text-foreground'>
                              {issue.title}
                            </span>
                          )}
                        </IssueTitleRow>
                        {hasDescription && (
                          <IssueDescription>
                            <MemoizedMarkdown
                              content={issue.description}
                              components={createMarkdownComponents({
                                markdownSource: issue.description,
                              })}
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
        </ResultBody>
      </ResultSection>
    );
  },
);

CodeReviewResult.displayName = 'CodeReviewResult';
