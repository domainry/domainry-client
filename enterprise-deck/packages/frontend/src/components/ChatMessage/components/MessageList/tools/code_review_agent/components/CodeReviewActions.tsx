import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { MoreIcon } from '@verdent/design/icons';
import { Button, Checkbox, TextButton } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useMemo } from 'react';
import { HoverModelConfigPopover } from '@/components/HoverModelConfigPopover';
import { SessionModel } from '@/models/SessionModel';
import {
  CODE_REVIEW_CHECKBOX_SIZE,
  CODE_REVIEW_FIX_ACTION_GROUP_CLASS_NAME,
  CODE_REVIEW_FIX_BUTTON_CLASS_NAME,
  CODE_REVIEW_FIX_BUTTON_SIZE,
  CODE_REVIEW_FIX_DIVIDER_CLASS_NAME,
  CODE_REVIEW_FIX_MENU_BUTTON_CLASS_NAME,
  CODE_REVIEW_FIX_MORE_ICON_SIZE,
  CODE_REVIEW_FIXED_BUTTON_CLASS_NAME,
  FooterLeft,
  FooterRight,
  FooterSection,
  FooterStats,
  SelectionPanel,
  SelectionPanelCount,
  SelectionPanelInner,
  SelectionPanelItem,
  SelectionPanelLabel,
  SeverityBadge,
} from '../CodeReviewAgentTool.styles';
import type { CodeReviewIssue, Severity, SeverityCounts } from './CodeReviewResult';

export type CodeReviewFixStatus =
  | 'pending'
  | 'fixing'
  | 'stopping'
  | 'stopped'
  | 'fixed';

export interface CodeReviewActionsProps {
  issues: CodeReviewIssue[];
  severityCounts: SeverityCounts;
  checkedIds: Set<string>;
  fixStatus: CodeReviewFixStatus;
  isExpanded: boolean;
  session: SessionModel;
  onToggleCheck: (id: string) => void;
  onToggleAll: () => void;
  onFix: () => void;
}

export const CodeReviewActions: React.FC<CodeReviewActionsProps> = observer(
  ({
    issues,
    severityCounts,
    checkedIds,
    fixStatus,
    isExpanded,
    session,
    onToggleCheck,
    onToggleAll,
    onFix,
  }) => {
    const isFixing = fixStatus === 'fixing';
    const isFixStopping = fixStatus === 'stopping';
    const isFixStopped = fixStatus === 'stopped';
    const isFixDone = fixStatus === 'fixed';
    const checkedCounts = useMemo(() => {
      const counts: SeverityCounts = { P0: 0, P1: 0, P2: 0 };
      issues.forEach(issue => {
        if (checkedIds.has(issue.id)) {
          counts[issue.severity]++;
        }
      });
      return counts;
    }, [issues, checkedIds]);

    const allChecked = issues.length > 0 && checkedIds.size === issues.length;
    const someChecked = checkedIds.size > 0 && checkedIds.size < issues.length;
    const isFixLocked = isFixing || isFixStopping || isFixDone;
    const isFixDisabled =
      checkedIds.size === 0 ||
      session.status === 'running' ||
      session.stopping ||
      isFixLocked;

    const handleToggleSeverity = useCallback(
      (severity: Severity) => {
        if (isFixLocked) return;
        const severityIssueIds = issues.filter(i => i.severity === severity).map(i => i.id);
        const allSeverityChecked = severityIssueIds.every(id => checkedIds.has(id));

        severityIssueIds.forEach(id => {
          if (allSeverityChecked) {
            onToggleCheck(id);
          } else if (!checkedIds.has(id)) {
            onToggleCheck(id);
          }
        });
      },
      [issues, checkedIds, isFixLocked, onToggleCheck],
    );

    const isSeverityChecked = useCallback(
      (severity: Severity) => {
        const severityIssues = issues.filter(i => i.severity === severity);
        return severityIssues.length > 0 && severityIssues.every(i => checkedIds.has(i.id));
      },
      [issues, checkedIds],
    );

    const isSeverityIndeterminate = useCallback(
      (severity: Severity) => {
        const severityIssues = issues.filter(i => i.severity === severity);
        const checkedCount = severityIssues.filter(i => checkedIds.has(i.id)).length;
        return checkedCount > 0 && checkedCount < severityIssues.length;
      },
      [issues, checkedIds],
    );

    if (issues.length === 0) return null;

    return (
      <FooterSection>
        <FooterLeft>
          {!isFixDone && (
            <SelectionPanel className='selection-panel'>
              <SelectionPanelInner
                className='bg-background-deck-overlay-modal-v2'
                isHorizontal={!isExpanded}
              >
                {severityCounts.P0 > 0 && (
                  <SelectionPanelItem onClick={() => handleToggleSeverity('P0')}>
                    <div onClick={e => e.stopPropagation()}>
                      <Checkbox
                        size={CODE_REVIEW_CHECKBOX_SIZE}
                        isSelected={isSeverityChecked('P0')}
                        isIndeterminate={isSeverityIndeterminate('P0')}
                        isDisabled={isFixLocked}
                        onValueChange={() => handleToggleSeverity('P0')}
                      />
                    </div>
                    <SelectionPanelLabel severity='P0'>P0</SelectionPanelLabel>
                    <SelectionPanelCount>:{severityCounts.P0}</SelectionPanelCount>
                  </SelectionPanelItem>
                )}
                {severityCounts.P1 > 0 && (
                  <SelectionPanelItem onClick={() => handleToggleSeverity('P1')}>
                    <div onClick={e => e.stopPropagation()}>
                      <Checkbox
                        size={CODE_REVIEW_CHECKBOX_SIZE}
                        isSelected={isSeverityChecked('P1')}
                        isIndeterminate={isSeverityIndeterminate('P1')}
                        isDisabled={isFixLocked}
                        onValueChange={() => handleToggleSeverity('P1')}
                      />
                    </div>
                    <SelectionPanelLabel severity='P1'>P1</SelectionPanelLabel>
                    <SelectionPanelCount>:{severityCounts.P1}</SelectionPanelCount>
                  </SelectionPanelItem>
                )}
                {severityCounts.P2 > 0 && (
                  <SelectionPanelItem onClick={() => handleToggleSeverity('P2')}>
                    <div onClick={e => e.stopPropagation()}>
                      <Checkbox
                        size={CODE_REVIEW_CHECKBOX_SIZE}
                        isSelected={isSeverityChecked('P2')}
                        isIndeterminate={isSeverityIndeterminate('P2')}
                        isDisabled={isFixLocked}
                        onValueChange={() => handleToggleSeverity('P2')}
                      />
                    </div>
                    <SelectionPanelLabel severity='P2'>P2</SelectionPanelLabel>
                    <SelectionPanelCount>:{severityCounts.P2}</SelectionPanelCount>
                  </SelectionPanelItem>
                )}
              </SelectionPanelInner>
            </SelectionPanel>
          )}
          <Checkbox
            size={CODE_REVIEW_CHECKBOX_SIZE}
            isSelected={allChecked}
            isIndeterminate={someChecked && !allChecked}
            isDisabled={isFixLocked}
            onValueChange={onToggleAll}
          />
          <FooterStats>
            {checkedIds.size === 0 ? (
              <button
                type='button'
                disabled={isFixLocked}
                onClick={onToggleAll}
                className='cursor-pointer disabled:cursor-default'
                style={{ color: 'var(--color-clear-850)' }}
              >
                {t`Select all`}
              </button>
            ) : (
              <>
                {checkedCounts.P0 > 0 && (
                  <>
                    <SeverityBadge severity='P0'>P0</SeverityBadge>
                    <span style={{ color: 'var(--color-clear-850)' }}>:{checkedCounts.P0}</span>
                    <span> </span>
                  </>
                )}
                {checkedCounts.P1 > 0 && (
                  <>
                    <SeverityBadge severity='P1'>P1</SeverityBadge>
                    <span style={{ color: 'var(--color-clear-850)' }}>:{checkedCounts.P1}</span>
                    <span> </span>
                  </>
                )}
                {checkedCounts.P2 > 0 && (
                  <>
                    <SeverityBadge severity='P2'>P2</SeverityBadge>
                    <span style={{ color: 'var(--color-clear-850)' }}>:{checkedCounts.P2}</span>
                  </>
                )}
              </>
            )}
          </FooterStats>
        </FooterLeft>
        <FooterRight>
          {isFixDone ? (
            <TextButton
              size='md'
              className={CODE_REVIEW_FIXED_BUTTON_CLASS_NAME}
              isDisabled
            >
              <Trans>Fixed</Trans>
            </TextButton>
          ) : isFixStopping ? (
            <TextButton
              size='md'
              className={CODE_REVIEW_FIXED_BUTTON_CLASS_NAME}
              isDisabled
            >
              <Trans>Stopping…</Trans>
            </TextButton>
          ) : isFixing ? (
            <TextButton
              size='md'
              className={CODE_REVIEW_FIXED_BUTTON_CLASS_NAME}
              isDisabled
            >
              <Trans>Fixing…</Trans>
            </TextButton>
          ) : (
            <div className={CODE_REVIEW_FIX_ACTION_GROUP_CLASS_NAME}>
              <Button
                variant='primary'
                size={CODE_REVIEW_FIX_BUTTON_SIZE}
                className={CODE_REVIEW_FIX_BUTTON_CLASS_NAME}
                isDisabled={isFixDisabled}
                onPress={onFix}
              >
                {isFixStopped ? t`Continue fixing` : t`Fix`}
              </Button>
              <div
                className={`${CODE_REVIEW_FIX_DIVIDER_CLASS_NAME} ${
                  isFixDisabled ? 'opacity-45' : ''
                }`}
              />
              <HoverModelConfigPopover
                chatboxData={session.getReviewFixChatboxData()}
                placement='bottom'
                title={t`Fix Model`}
              >
                <Button
                  variant='primary'
                  size={CODE_REVIEW_FIX_BUTTON_SIZE}
                  className={CODE_REVIEW_FIX_MENU_BUTTON_CLASS_NAME}
                  isDisabled={isFixDisabled}
                >
                  <MoreIcon size={CODE_REVIEW_FIX_MORE_ICON_SIZE} />
                </Button>
              </HoverModelConfigPopover>
            </div>
          )}
        </FooterRight>
      </FooterSection>
    );
  },
);

CodeReviewActions.displayName = 'CodeReviewActions';
