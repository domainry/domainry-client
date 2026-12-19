import { appViewModel } from '@/components/AppViewModel';
import { useChatTurnItem } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import type { SessionModel } from '@/models/SessionModel';
import { t } from '@lingui/core/macro';
import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CodeReviewIssue, Severity, SeverityCounts } from '../components/CodeReviewResult';

const PRIORITY_SEVERITY_MAP: Record<number, Severity> = { 0: 'P0', 1: 'P1', 2: 'P2' };
const CODE_REVIEW_FIX_SEPARATOR = '\n\n---\n\n';

function formatCodeReviewIssueForFix(issue: CodeReviewIssue): string {
  return `File: ${issue.filePath}\nLines: ${issue.lineRange}\nIssue: ${issue.description}`;
}

function getRestoredCheckedIds(issues: CodeReviewIssue[], fixContent?: string): Set<string> {
  if (!fixContent) return new Set();
  const selectedIssueContents = new Set(fixContent.split(CODE_REVIEW_FIX_SEPARATOR));
  return new Set(
    issues
      .filter(issue => selectedIssueContents.has(formatCodeReviewIssueForFix(issue)))
      .map(issue => issue.id),
  );
}

export function useCodeReviewData(session: SessionModel) {
  const turn = useChatTurnItem();

  const submitReviewData = useMemo(() => {
    const messages = turn?.agentWorkingTree?.messages ?? [];
    // Walk from the end: the model may retry submit_code_review after
    // validation failures; the latest call has the complete findings to render
    // and to approve. Picking the first call leaves stale/partial input bound
    // to the UI, and the resulting "approved fixes" payload becomes empty.
    let submitReviewTool: AgentWorkingTreeToolCallMessage<'submit_code_review'> | null = null;
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.type === 'toolCall' && msg.toolName === 'submit_code_review') {
        submitReviewTool = msg as AgentWorkingTreeToolCallMessage<'submit_code_review'>;
        break;
      }
    }
    return submitReviewTool;
  }, [turn?.agentWorkingTree?.messages]);

  const submitReviewToolId = submitReviewData?.id;
  const submitReviewInput = submitReviewData?.toolInput;
  const summary = submitReviewInput?.overall_explanation ?? '';
  const findings = submitReviewInput?.findings;

  const issues: CodeReviewIssue[] = useMemo(() => {
    if (!Array.isArray(findings)) return [];
    return findings.map((finding, index) => ({
      id: `finding-${index}`,
      severity: PRIORITY_SEVERITY_MAP[finding.priority] ?? 'P2',
      title: finding.title,
      description: finding.body,
      file: finding.code_location?.absolute_file_path?.split('/').pop() ?? '',
      filePath: finding.code_location?.absolute_file_path ?? '',
      lineRange: finding.code_location?.line_range
        ? `${finding.code_location.line_range.start}-${finding.code_location.line_range.end}`
        : '',
      confidenceScore: finding.confidence_score,
    }));
  }, [findings]);

  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set<string>());
  const isFixDone = submitReviewData?.userPendingStatus === 'done';
  const restoredCheckedIds = useMemo(
    () => getRestoredCheckedIds(issues, submitReviewData?.userResponse?.content),
    [issues, submitReviewData?.userResponse?.content],
  );

  useEffect(() => {
    if (!isFixDone || restoredCheckedIds.size === 0) return;
    setCheckedIds(restoredCheckedIds);
  }, [isFixDone, restoredCheckedIds]);

  const handleToggleCheck = useCallback((id: string) => {
    setCheckedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleToggleAll = useCallback(() => {
    setCheckedIds(prev => {
      if (prev.size === issues.length) {
        return new Set();
      }
      return new Set(issues.map(i => i.id));
    });
  }, [issues]);

  const severityCounts = useMemo(() => {
    const counts: SeverityCounts = { P0: 0, P1: 0, P2: 0 };
    issues.forEach(issue => {
      counts[issue.severity]++;
    });
    return counts;
  }, [issues]);

  const handleFix = useCallback(async () => {
    console.log('[CR-FIX] handleFix called', {
      hasSession: !!session,
      checkedSize: checkedIds.size,
      isFixDone,
      submitReviewToolId,
      sessionStatus: session?.status,
    });
    if (!session || checkedIds.size === 0 || isFixDone || !submitReviewToolId) {
      console.log('[CR-FIX] handleFix early return', {
        noSession: !session,
        noChecked: checkedIds.size === 0,
        isFixDone,
        noToolId: !submitReviewToolId,
      });
      return;
    }

    const selectedIssues = issues.filter(issue => checkedIds.has(issue.id));
    const fixContent = selectedIssues
      .map(formatCodeReviewIssueForFix)
      .join(CODE_REVIEW_FIX_SEPARATOR);

    console.log('[CR-FIX] calling approveFix', {
      toolId: submitReviewToolId,
      issueCount: selectedIssues.length,
      fixContentLength: fixContent.length,
    });

    try {
      await session.approveFix(submitReviewToolId, fixContent);
      console.log('[CR-FIX] approveFix resolved successfully');
    } catch (error) {
      console.error('[CR-FIX] approveFix failed', error);
      appViewModel.showErrorToast(t`Failed to fix issues`, error);
    }
  }, [session, checkedIds, issues, submitReviewToolId, isFixDone]);

  const hasResult = summary || issues.length > 0;
  const isGenerating =
    !hasResult &&
    submitReviewData &&
    (submitReviewData.toolStatus === 'streaming' || submitReviewData.toolStatus === 'calling');

  return {
    submitReviewData,
    summary,
    issues,
    checkedIds,
    handleToggleCheck,
    handleToggleAll,
    severityCounts,
    isFixDone,
    handleFix,
    hasResult,
    isGenerating: !!isGenerating,
  };
}
