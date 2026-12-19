import { t } from '@lingui/core/macro';
import styled from '@emotion/styled';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ArrowDownAIcon, PermissionsIcon, RulesIcon } from '@verdent/design/icons';
import { Button, IconButton, Popover, PopoverTrigger } from '@verdent/design/v2';
import type { PermissionContext } from '@verdent/shared';
import { BUILTIN_SUBAGENT_NAMES } from '@verdent/shared/constants';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useContext, useEffect, useState } from 'react';
import {
  AGENT_WORKING_TREE_SCENES,
  useAgentWorkingTreeContext,
  useAgentWorkingTreeScene,
} from '@/components/ChatMessage/context/AgentWorkingTreeContext';
import { ChatMessageContext } from '@/components/ChatMessage/context/ChatMessageContext';
import { useChatTurnItem } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import { MenuItem, MenuPopoverContent } from '@/components/common/PopoverMenu';
import { ToolErrorBoundary } from '../common/ToolErrorBoundary';
import type { ToolPropsForName, ToolWrapperProps } from '../hooks/helpers';
import { isRuntimeOnlyToolResultText } from '../runtimeOnlyDisplayText';
import ActivatePlanModeTool from './activate_plan_mode/ActivatePlanModeTool';
import AskUserConfirmationTool from './ask_user_confirmation/AskUserConfirmationTool';
import BashBackgroundTool from './bash/BashBackgroundTool';
import BashTool from './bash/BashTool';
import BrowserTool from './browser/BrowserTool';
import ClarificationTool from './clarification/ClarificationTool';
import DefaultTool from './default/DefaultTool';
import { DynamicToolInvoke, DynamicToolSearch } from './dynamic/DynamicTool';
import { isDynamicToolInvokeName } from './dynamic/dynamicToolPresentation';
import ApplyPatchTool from './file_edit/ApplyPatchTool';
import { EditTool } from './file_edit/EditTool';
import MultiEditTool from './file_edit/MultiEditTool';
import BatchFileReadTool from './file_read/BatchFileReadTool';
import ReadTool from './file_read/ReadTool';
import WriteTool from './file_write/WriteTool';
import KnowledgeTool from './knowledge/KnowledgeTool';
import MCPTool from './mcp/MCPTool';
import McpAuthorizationTool from './mcp_authorization/McpAuthorizationTool';
import OpenInBrowserTool from './open_in_browser/OpenInBrowserTool';
import SearchTool from './search/SearchTool';
import SkillTool from './skill/SkillTool';
import AgentTool from './spawn_subagent/AgentTool';
import AgentToolV2 from './spawn_subagent/AgentToolV2';
import SubagentTabsTool from './subagent_tabs/SubagentTabsTool';
import PlanTool from './submit_plan/PlanTool';
import TodoTool from './todo_update/TodoTool';
import ViewImageTool from './view_image/ViewImageTool';
import WebFetchTool from './web_fetch/WebFetchTool';
import WebSearchTool from './web_search/WebSearchTool';

const isReadToolName = (toolName: string) => toolName.includes('read');

const AGENT_TOOL_V2_TYPES: Set<string> = new Set([
  BUILTIN_SUBAGENT_NAMES.MULTI_MODEL_PLANNER,
]);

const isAgentToolV2 = (tool: ToolWrapperProps['tool']) => {
  if (tool.toolName !== 'spawn_subagent') return false;
  const subagentType = (tool.toolInput as { subagent_type?: string } | undefined)?.subagent_type;
  return AGENT_TOOL_V2_TYPES.has(subagentType ?? '');
};

const isPlanGeneratorSubagent = (tool: ToolWrapperProps['tool']) => {
  if (tool.toolName !== 'spawn_subagent') return false;
  const subagentType = (tool.toolInput as { subagent_type?: string } | undefined)?.subagent_type;
  return typeof subagentType === 'string' && subagentType.startsWith('plan-generator-');
};

const TOOL_DISPLAY_NAMES: Record<string, string> = {
  file_write: 'Write File',
  file_edit: 'Edit File',
  apply_patch: 'Edit File',
  file_read: 'Read File',
  batch_file_read: 'Read File',
  bash: 'Run Command',
  run_shell_command: 'Run Command',
  bash_background: 'Run Background Command',
  glob: 'Search Files',
  grep: 'Search',
  grep_content: 'Search Content',
  grep_file: 'Search Files',
  list_dir: 'List Directory',
  web_fetch: 'Fetch Web',
  web_search: 'Web Search',
  open_in_browser: 'Open in Browser',
  web_open_in_browser: 'Open in Browser',
  spawn_subagent: 'Sub Agent',
  skill: 'Skill',
  todo_update: 'Todo',
  submit_plan: 'Plan',
  submit_code_review: 'Code Review',
  clarification_tool: 'Clarification',
  knowledge_read_reference: 'Read Knowledge',
  knowledge_propose_edit: 'Propose Knowledge Edit',
  knowledge_apply_edit: 'Apply Knowledge Edit',
  knowledge_write_document: 'Write Knowledge Document',
  knowledge_command_capabilities: 'Discover Knowledge Commands',
  knowledge_execute_command: 'Execute Knowledge Command',
};

function getToolDisplayName(toolName: string): string {
  if (toolName.startsWith('mcp_')) return `MCP: ${toolName.replace(/^mcp_/, '')}`;
  return TOOL_DISPLAY_NAMES[toolName] || toolName;
}

/** Map riskLevel string (e.g. "HIGH", "CRITICAL") to a display color */
function getRiskLevelColor(riskLevel: string): string {
  switch (riskLevel.toLowerCase()) {
    case 'critical':
      return 'var(--color-status-error-error-v2)';
    case 'high':
      return 'var(--color-status-error-error-v2)';
    case 'medium':
      return 'var(--color-status-warning-warning-v2)';
    case 'low':
      return 'var(--color-status-success-success-v2)';
    default:
      return 'var(--color-black-clear-45-v2)';
  }
}

type PermissionDecision = 'allow' | 'deny' | 'allow_session' | 'allow_always';

const AllowPermissionDropdown: React.FC<{
  isSubmitting: boolean;
  onAllowOnce: () => void;
  onAllowForTask: () => void;
}> = ({ isSubmitting, onAllowOnce, onAllowForTask }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Popover
      placement='bottom-end'
      offset={4}
      triggerScaleOnOpen={false}
      isOpen={isOpen}
      onOpenChange={setIsOpen}
    >
      <PopoverTrigger>
        <Button variant='primary' size={28} isDisabled={isSubmitting}>
          <Trans>Allow</Trans>
          <ArrowDownAIcon size={12} aria-hidden className='shrink-0' />
        </Button>
      </PopoverTrigger>
      <MenuPopoverContent
        className='min-w-[140px]'
        contentClassName='!min-w-[152px]'
      >
        <MenuItem
          label={<Trans>Allow Once</Trans>}
          onClick={() => {
            setIsOpen(false);
            onAllowOnce();
          }}
        />
        <MenuItem
          label={<Trans>Allow for this task</Trans>}
          onClick={() => {
            setIsOpen(false);
            onAllowForTask();
          }}
        />
      </MenuPopoverContent>
    </Popover>
  );
};

const PermissionActions: React.FC<{
  toolCallId: string;
  toolName: string;
  displayName?: string;
  interruptId?: string;
  permissionContext?: PermissionContext;
}> = observer(({ toolCallId, toolName, displayName, interruptId, permissionContext }) => {
  useLingui();
  const context = useContext(ChatMessageContext);
  const session = context?.session;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editableRule, setEditableRule] = useState(permissionContext?.suggestedRule ?? '');
  const resolvedDisplayName = displayName || getToolDisplayName(toolName);
  const isBashTool = toolName.includes('bash') || toolName.includes('command');
  const riskLevel = permissionContext?.riskLevel;
  const riskColor = riskLevel ? getRiskLevelColor(riskLevel) : undefined;
  const normalizedRule = editableRule.trim();

  useEffect(() => {
    setEditableRule(permissionContext?.suggestedRule ?? '');
  }, [permissionContext?.suggestedRule]);

  const handleDecision = useCallback(
    async (decision: PermissionDecision, extra?: { suggestedRule?: string; toolName?: string }) => {
      if (!session || isSubmitting) return;
      setIsSubmitting(true);
      session.clearPermissionPending(toolCallId);
      try {
        await session.sendControlMessage('permission_response', toolCallId, {
          decision,
          ...(extra?.suggestedRule ? { suggestedRule: extra.suggestedRule } : {}),
          ...(extra?.toolName ? { toolName: extra.toolName } : {}),
          ...(interruptId ? { interruptId } : {}),
        });
      } catch {
        // Dialog already dismissed; no retry needed
      } finally {
        setIsSubmitting(false);
      }
    },
    [session, toolCallId, interruptId, isSubmitting],
  );

  if (!isBashTool) {
    return (
      <PermissionBar>
        <PermissionCopy>
          <PermissionTitle>
            <PermissionsIcon
              size={16}
              className='shrink-0 text-status-warning-warning-v2'
            />
            <span>{resolvedDisplayName}</span>
          </PermissionTitle>
          <PermissionDescription>
            <Trans>Permission required</Trans>
          </PermissionDescription>
        </PermissionCopy>
        <PermissionButtons>
          <Button
            variant='outline'
            size={28}
            disabled={isSubmitting}
            onClick={() => handleDecision('deny')}
          >
            <Trans>Deny</Trans>
          </Button>
          <AllowPermissionDropdown
            isSubmitting={isSubmitting}
            onAllowOnce={() => handleDecision('allow')}
            onAllowForTask={() => handleDecision('allow_session')}
          />
        </PermissionButtons>
      </PermissionBar>
    );
  }

  return (
    <BashPermissionBar>
      <PermissionCopy $stacked>
        <PermissionTitle>
          <PermissionsIcon
            size={16}
            className='shrink-0 text-status-warning-warning-v2'
          />
          <span>{resolvedDisplayName}</span>
          {riskLevel && (
            <RiskLevelBadge style={{ color: riskColor, borderColor: riskColor }}>
              {riskLevel.toUpperCase()}
            </RiskLevelBadge>
          )}
        </PermissionTitle>
        <PermissionDescription>
          <PermissionDescriptionText>
            <Trans>Permission required</Trans>
            {permissionContext?.suggestedRule !== undefined && (
              <>
                {' · '}
                <Trans>Always allow this command pattern</Trans>
              </>
            )}
          </PermissionDescriptionText>
        </PermissionDescription>
      </PermissionCopy>

      {permissionContext?.suggestedRule !== undefined && (
        <RuleEditorSection>
          <RuleInputWrapper>
            <RuleInput
              value={editableRule}
              onChange={e => setEditableRule(e.target.value)}
              placeholder='cd *'
              disabled={isSubmitting}
              spellCheck={false}
            />
            <IconButton
              size={20}
              icon={<RulesIcon />}
              tooltip={<Trans>Save rule</Trans>}
              aria-label='Save rule'
              disabled={isSubmitting || !normalizedRule}
              className='absolute right-1 top-1/2 -translate-y-1/2 text-black-clear-45-v2'
              onClick={() =>
                handleDecision('allow_always', {
                  suggestedRule: normalizedRule,
                  toolName: permissionContext?.toolName ?? toolName,
                })
              }
            />
          </RuleInputWrapper>
        </RuleEditorSection>
      )}

      <BashPermissionActionsRow>
        <PermissionButtons>
          <Button
            variant='outline'
            size={28}
            disabled={isSubmitting}
            onClick={() => handleDecision('deny')}
          >
            <Trans>Deny</Trans>
          </Button>
          <AllowPermissionDropdown
            isSubmitting={isSubmitting}
            onAllowOnce={() => handleDecision('allow')}
            onAllowForTask={() => handleDecision('allow_session')}
          />
        </PermissionButtons>
      </BashPermissionActionsRow>
    </BashPermissionBar>
  );
});

/** Matches the supported MCP authorization tool and earlier non-plugin aliases. */
const isMcpAuthorizationToolName = (toolName: string) => {
  return (
    toolName === 'mcp_authorization_tool' ||
    toolName === 'mcp_authorization' ||
    toolName === 'mcp_auth'
  );
};

interface ToolExpandDisplayProps extends ToolWrapperProps {
  forceLoading?: boolean;
}

// TODO 梳理所有tool，使用确定的tool名
const ToolExpandDisplayComponent: React.FC<ToolExpandDisplayProps> = ({
  tool: sourceTool,
  forceLoading = false,
}) => {
  const { scene } = useAgentWorkingTreeScene();
  const { tree: contextTree } = useAgentWorkingTreeContext();
  const isCodeReview = scene === AGENT_WORKING_TREE_SCENES.CODE_REVIEW;
  const turn = useChatTurnItem();
  const pendingEntry = turn?.permissionPendings?.[sourceTool.id];
  const isPermissionPending = !!pendingEntry;
  const normalizedTool = isRuntimeOnlyToolResultText(sourceTool.toolResult)
    ? { ...sourceTool, toolResult: undefined, toolResultImages: undefined }
    : sourceTool;
  const displayTool =
    forceLoading && sourceTool.userPendingStatus !== 'pending'
      ? { ...normalizedTool, toolStatus: 'calling' as const }
      : normalizedTool;

  const renderToolContent = () => {
    const tool = displayTool;
    const toolName = tool.toolName.toLowerCase();

    if (tool.displayName && tool.toolInput && typeof tool.toolInput === 'object' && 'redacted' in tool.toolInput && tool.toolInput.redacted === true) {
      const errorLabel = tool.toolResult === '云端工作区已拒绝额外权限' ? '云端工作区已拒绝额外权限' : t`Failed`;
      const result = tool.toolStatus === 'error' ? errorLabel : tool.toolStatus === 'success' ? t`Completed` : '';
      const label = [tool.displayName, result].filter(Boolean).join(' · ');
      return <DefaultTool tool={tool} renderLabel={() => label} hideParameters disableExpansion />;
    }

    if (isMcpAuthorizationToolName(toolName)) {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <McpAuthorizationTool tool={tool} />
        </ToolErrorBoundary>
      );
    }

    if (toolName === 'tool_search') {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <DynamicToolSearch tool={tool} />
        </ToolErrorBoundary>
      );
    }

    if (isDynamicToolInvokeName(toolName)) {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <DynamicToolInvoke tool={tool} />
        </ToolErrorBoundary>
      );
    }

    if (toolName.startsWith('mcp_')) {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <MCPTool tool={tool} />
        </ToolErrorBoundary>
      );
    }

    if (toolName === 'skill') {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <SkillTool tool={tool as ToolPropsForName<'skill'>['tool']} />
        </ToolErrorBoundary>
      );
    }

    if (toolName === 'webfetch' || toolName.includes('web_fetch')) {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <WebFetchTool tool={tool as ToolPropsForName<'web_fetch'>['tool']} />
        </ToolErrorBoundary>
      );
    }
    if (toolName === 'open_in_browser' || toolName === 'web_open_in_browser') {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <OpenInBrowserTool
            tool={tool as ToolPropsForName<'open_in_browser' | 'web_open_in_browser'>['tool']}
          />
        </ToolErrorBoundary>
      );
    }
    if (toolName === 'web_search' || toolName.includes('web_search')) {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <WebSearchTool tool={tool as ToolPropsForName<'web_search'>['tool']} />
        </ToolErrorBoundary>
      );
    }
    if (
      toolName === 'list_dir' ||
      toolName === 'grep' ||
      toolName === 'grep_content' ||
      toolName === 'grep_file' ||
      toolName === 'glob'
    ) {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <SearchTool
            tool={
              tool as ToolPropsForName<
                'glob' | 'grep' | 'grep_content' | 'grep_file' | 'list_dir'
              >['tool']
            }
          />
        </ToolErrorBoundary>
      );
    }
    if (toolName === 'batch_file_read') {
      return (
        <ToolErrorBoundary toolName={tool.toolName} isReadTool>
          <BatchFileReadTool tool={tool as ToolPropsForName<'batch_file_read'>['tool']} />
        </ToolErrorBoundary>
      );
    }
    if (toolName === 'view_image') {
      return (
        <ToolErrorBoundary toolName={tool.toolName} isReadTool>
          <ViewImageTool tool={tool} />
        </ToolErrorBoundary>
      );
    }
    if (toolName === 'codex_diff') {
      return null;
    }
    if (toolName === 'codex_plan') {
      const planTool = tool as ToolPropsForName<'codex_plan'>['tool'];
      const todoTool = {
        ...planTool,
        toolName: 'todo_update',
        toolInput: {
          todos: (planTool.toolInput?.plan ?? []).map(item => ({
            content: item.step,
            status: item.status === 'inProgress' ? 'in_progress' : item.status,
          })),
        },
      } as ToolPropsForName<'todo_update'>['tool'];
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <TodoTool tool={todoTool} />
        </ToolErrorBoundary>
      );
    }
    if (toolName === 'codex_review') {
      const reviewTool = tool as ToolPropsForName<'codex_review'>['tool'];
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <DefaultTool tool={reviewTool} renderLabel={() => 'Review'} />
        </ToolErrorBoundary>
      );
    }

    // Knowledge tools must be resolved before the generic substring-based
    // file tool branches below. Both `knowledge_propose_edit` and
    // `knowledge_apply_edit` contain "edit" in their names, so checking them
    // later incorrectly renders an EditTool instead of the trusted Knowledge
    // diff/confirmation card.
    if (
      toolName === 'knowledge_read_reference' ||
      toolName === 'knowledge_propose_edit' ||
      toolName === 'knowledge_apply_edit' ||
      toolName === 'knowledge_write_document' ||
      toolName === 'knowledge_command_capabilities' ||
      toolName === 'knowledge_execute_command'
    ) {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <KnowledgeTool tool={tool} />
        </ToolErrorBoundary>
      );
    }

    if (toolName === 'codex_dynamic_tool') {
      const dynamicTool = tool as ToolPropsForName<'codex_dynamic_tool'>['tool'];
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <DefaultTool tool={dynamicTool} renderLabel={() => 'Dynamic Tool'} />
        </ToolErrorBoundary>
      );
    }
    if (toolName === 'codex_collab_tool') {
      const collabTool = tool as ToolPropsForName<'codex_collab_tool'>['tool'];
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <DefaultTool tool={collabTool} renderLabel={() => 'Collab Tool'} />
        </ToolErrorBoundary>
      );
    }
    if (toolName.includes('write')) {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <WriteTool tool={tool as ToolPropsForName<'file_write'>['tool']} />
        </ToolErrorBoundary>
      );
    }
    if (toolName.includes('read')) {
      return (
        <ToolErrorBoundary toolName={tool.toolName} isReadTool>
          <ReadTool tool={tool as ToolPropsForName<'file_read'>['tool']} />
        </ToolErrorBoundary>
      );
    }
    if (toolName === 'apply_patch' || toolName.includes('patch')) {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <ApplyPatchTool tool={tool as ToolPropsForName<'apply_patch'>['tool']} />
        </ToolErrorBoundary>
      );
    }
    if (toolName === 'file_edit_parallel' || toolName === 'multiedit') {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <MultiEditTool tool={tool as ToolPropsForName<'file_edit_parallel'>['tool']} />
        </ToolErrorBoundary>
      );
    }
    if (toolName.includes('edit') || toolName === 'multiedit') {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <EditTool tool={tool as ToolPropsForName<'file_edit' | 'file_edit_parallel'>['tool']} />
        </ToolErrorBoundary>
      );
    }

    if (toolName === 'bash_background') {
      const backgroundTool = tool as ToolPropsForName<'bash_background'>['tool'];

      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <BashBackgroundTool tool={backgroundTool} />
        </ToolErrorBoundary>
      );
    }
    if (toolName.includes('bash') || toolName.includes('command')) {
      const bashTool = tool as ToolPropsForName<'bash'>['tool'];

      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <BashTool tool={bashTool} />
        </ToolErrorBoundary>
      );
    }

    if (toolName.includes('agent') || toolName.includes('spawn')) {
      const subagentTool = tool as ToolPropsForName<'spawn_subagent'>['tool'];

      if (isCodeReview) {
        return (
          <ToolErrorBoundary toolName={tool.toolName}>
            <AgentTool
              tool={subagentTool}
              displayNameOverride='Code Reviewer'
              detailScene={AGENT_WORKING_TREE_SCENES.CODE_REVIEW}
            />
          </ToolErrorBoundary>
        );
      }

      if (isPlanGeneratorSubagent(tool)) {
        const planGenerators =
          contextTree?.messages.filter(
            msg =>
              msg.type === 'toolCall' &&
              msg.toolName === 'spawn_subagent' &&
              typeof (msg.toolInput as { subagent_type?: string } | undefined)?.subagent_type ===
                'string' &&
              (msg.toolInput as { subagent_type: string }).subagent_type.startsWith(
                'plan-generator-',
              ),
          ) ?? [];

        if (planGenerators.length === 1) {
          return (
            <ToolErrorBoundary toolName={tool.toolName}>
              <AgentToolV2 tool={subagentTool} />
            </ToolErrorBoundary>
          );
        }

        if (planGenerators.length > 1 && planGenerators[0]?.id === tool.id) {
          return (
            <ToolErrorBoundary toolName={tool.toolName}>
              <SubagentTabsTool title='Plan Generator' subagentPrefix='plan-generator-' />
            </ToolErrorBoundary>
          );
        }
        return null;
      }

      if (isAgentToolV2(tool)) {
        return (
          <ToolErrorBoundary toolName={tool.toolName}>
            <AgentToolV2 tool={subagentTool} />
          </ToolErrorBoundary>
        );
      }

      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <AgentTool tool={subagentTool} />
        </ToolErrorBoundary>
      );
    }

    if (toolName.includes('todo')) {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <TodoTool tool={tool as ToolPropsForName<'todo_update'>['tool']} />
        </ToolErrorBoundary>
      );
    }

    if (toolName === 'submit_plan') {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <PlanTool tool={tool as ToolPropsForName<'submit_plan'>['tool']} />
        </ToolErrorBoundary>
      );
    }

    if (toolName === 'submit_code_review') {
      return;
    }

    if (toolName === 'activate_plan_mode' || toolName === 'exit_plan_mode') {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <ActivatePlanModeTool tool={tool} />
        </ToolErrorBoundary>
      );
    }

    if (toolName === 'ask_user_confirmation') {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <AskUserConfirmationTool
            tool={tool as ToolPropsForName<'ask_user_confirmation'>['tool']}
          />
        </ToolErrorBoundary>
      );
    }

    if (toolName === 'clarification_tool') {
      return (
        <ToolErrorBoundary toolName={tool.toolName}>
          <ClarificationTool tool={tool as ToolPropsForName<'clarification_tool'>['tool']} />
        </ToolErrorBoundary>
      );
    }

    if (toolName.startsWith('browser_')) {
      return (
        <ToolErrorBoundary toolName={tool.toolName} isReadTool={isReadToolName(toolName)}>
          <BrowserTool tool={tool} />
        </ToolErrorBoundary>
      );
    }

    return (
      <ToolErrorBoundary toolName={tool.toolName} isReadTool={isReadToolName(toolName)}>
        <DefaultTool tool={tool} />
      </ToolErrorBoundary>
    );
  };

  return (
    <>
      {renderToolContent()}
      {isPermissionPending && pendingEntry && (
        <PermissionActions
          toolCallId={pendingEntry.toolCallId!}
          toolName={sourceTool.toolName}
          displayName={sourceTool.displayName ?? pendingEntry.displayName}
          interruptId={pendingEntry.interruptId}
          permissionContext={pendingEntry.permissionContext}
        />
      )}
    </>
  );
};

export const ToolExpandDisplay = React.memo(ToolExpandDisplayComponent);

const PermissionBar = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 70px;
  padding: 12px;
  margin-top: 4px;
  border: 0.5px solid var(--color-border-clear-10-6-v2);
  border-radius: 12px;
  background: var(--color-background-feed-AI-background-v2);
`;

const BashPermissionBar = styled(PermissionBar)`
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
`;

const BashPermissionActionsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  width: 100%;
  min-width: 0;
`;

const PermissionCopy = styled.div<{ $stacked?: boolean }>`
  display: flex;
  flex: ${({ $stacked }) => ($stacked ? 'none' : '1 1 240px')};
  width: ${({ $stacked }) => ($stacked ? '100%' : 'auto')};
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
`;

const PermissionTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 20px;
  color: var(--color-black-clear-85-v2);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
`;

const PermissionDescription = styled.div`
  box-sizing: border-box;
  display: block;
  width: 100%;
  min-height: 18px;
  padding-left: 22px;
  color: var(--color-black-clear-45-v2);
  font-size: 12px;
  font-weight: 400;
  line-height: 18px;
`;

const PermissionDescriptionText = styled.span`
  display: inline;
`;

const RiskLevelBadge = styled.span`
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 14px;
  padding: 0 4px 1px;
  border-radius: 3px;
  border: 1px solid;
  font-size: 8px;
  font-weight: 700;
  line-height: 10px;
  letter-spacing: 0.5px;
`;

const PermissionButtons = styled.div`
  display: flex;
  gap: 8px;
  flex: 0 1 auto;
  flex-wrap: wrap;
  justify-content: flex-end;
  max-width: 100%;
  min-width: 0;
  margin-left: auto;
`;

const RuleEditorSection = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  margin-bottom: 4px;
  padding-left: 22px;
`;

const RuleInputWrapper = styled.div`
  position: relative;
  width: 100%;
  min-width: 0;
`;

const RuleInput = styled.input`
  box-sizing: border-box;
  width: 100%;
  height: 28px;
  font-family: var(--font-mono, 'SF Mono', 'Fira Code', 'Fira Mono', Menlo, monospace);
  font-size: 12px;
  line-height: 18px;
  padding: 4px 30px 4px 8px;
  border: 0.5px solid var(--color-border-clear-10-6-v2);
  border-radius: 8px;
  background: var(--color-background-feed-AI-black-background-v2);
  color: var(--color-black-clear-85-v2);
  outline: none;
  min-width: 0;

  &:focus {
    border-color: var(--color-black-clear-25-v2);
    box-shadow: 0 0 0 1px var(--color-black-clear-25-v2);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;
