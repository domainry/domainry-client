import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';

import { HoverModelConfigPopover } from '@/components/HoverModelConfigPopover';
import { SessionModel } from '@/models/SessionModel';
import { MoreIcon } from '@verdent/design/icons';
import { Button, Checkbox, TextButton } from '@verdent/design/v2';
import React, { useCallback, useMemo } from 'react';
import {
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
} from '../AgentToolV2.styles';
import type { CodeReviewIssue, Severity, SeverityCounts } from './CodeReviewResult';

export interface CodeReviewActionsProps {
  issues: CodeReviewIssue[];
  severityCounts: SeverityCounts;
  checkedIds: Set<string>;
  isFixDone: boolean;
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
    isFixDone,
    isExpanded,
    session,
    onToggleCheck,
    onToggleAll,
    onFix,
  }) => {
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

    const handleToggleSeverity = useCallback(
      (severity: Severity) => {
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
      [issues, checkedIds, onToggleCheck],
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
                        size='xs'
                        isSelected={isSeverityChecked('P0')}
                        isIndeterminate={isSeverityIndeterminate('P0')}
                        isDisabled={isFixDone}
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
                        size='xs'
                        isSelected={isSeverityChecked('P1')}
                        isIndeterminate={isSeverityIndeterminate('P1')}
                        isDisabled={isFixDone}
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
                        size='xs'
                        isSelected={isSeverityChecked('P2')}
                        isIndeterminate={isSeverityIndeterminate('P2')}
                        isDisabled={isFixDone}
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
            size='xs'
            isSelected={allChecked}
            isIndeterminate={someChecked && !allChecked}
            isDisabled={isFixDone}
            onValueChange={onToggleAll}
          />
          <FooterStats>
            {checkedIds.size === 0 ? (
              <span style={{ color: 'var(--color-clear-850)' }}>{t`Select all`}</span>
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
            <TextButton size='md' className='!leading-[18px]' isDisabled>
              <Trans>Fixed</Trans>
            </TextButton>
          ) : (
            <div className='flex items-center'>
              <Button
                variant='primary'
                size='sm'
                className='!rounded-r-none bg-clear-900 hover:bg-clear-800'
                isDisabled={checkedIds.size === 0 || session.status === 'running'}
                onPress={onFix}
              >
                {t`Fix`}
              </Button>
              <div
                className={`flex items-center justify-center h-[24px] w-[1px] bg-clear-900 ${checkedIds.size === 0 || session.status === 'running' ? 'opacity-45' : ''}`}
              >
                <div className='h-[14px] w-[1px] bg-white-clear-15-v2' />
              </div>
              <HoverModelConfigPopover
                chatboxData={session.getReviewFixChatboxData()}
                placement='bottom'
                title={t`Fix Model`}
              >
                <Button
                  variant='primary'
                  size='sm'
                  className='!min-w-0 !px-2 !rounded-l-none bg-clear-900 hover:bg-clear-800'
                  isDisabled={checkedIds.size === 0 || session.status === 'running'}
                >
                  <MoreIcon size={16} />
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
