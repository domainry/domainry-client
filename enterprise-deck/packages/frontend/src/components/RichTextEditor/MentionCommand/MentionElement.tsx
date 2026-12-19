import { t } from '@lingui/core/macro';
import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { useAttachmentUploadController } from '@verdent/app-shared-ui';
import { Tooltip } from '@verdent/design';
import {
  DocumentIcon,
  Folder2Icon,
  GitMergeIcon,
  LassoSelectIcon,
  RobotIcon,
  SelectModeIcon,
  SidebarSkillsIcon,
  TerminalIcon,
  TodoIcon,
} from '@verdent/design/icons';
import type { SubagentColor } from '@verdent/main/types';
import { observer } from 'mobx-react-lite';
import { appController } from '../../../models/AppController';
import { PlanEditorInput } from '../../../services/editor/PlanEditorInput';
import { workspaceContainerRegistry } from '../../../services/WorkspaceContainerRegistry';

import { createTabContextFromProject } from '../../../utils/createTabContext';
import { FileIcon } from '../../FileIcon';
import { InlineNode } from '../InlineNode';
import { createSuggestionElement } from '../shared/SuggestionElement';
import {
  decodeKnowledgeReference,
  decodeKnowledgeScopeReference,
  getKnowledgeQuoteSummary,
} from './knowledgeMention';

export interface MentionNodeAttrs {
  text: string;
  title: string;
  color: SubagentColor;
  description?: string;
  agentType?: string;
  type?:
    | 'fs'
    | 'subagent'
    | 'conflict'
    | 'task'
    | 'plan'
    | 'skill'
    | 'terminal'
    | 'project'
    | 'element'
    | 'knowledge'
    | 'knowledge_scope'
    | 'image-annotation';
  isDirectory?: boolean;
  startLine?: number;
  endLine?: number;
  sessionId?: string;
  planId?: string;
  skillId?: string;
  scope?: 'worker' | 'manager';
  terminalId?: string;
  projectId?: string;
  workspaceId?: string;
  workspaceName?: string;
  projectPath?: string;
  branch?: string;
  path?: string;
  startPos?: number;
  endPos?: number;
  selectContent?: string;
  mtimeMs?: string;
  knowledgeReference?: string;
  knowledgeScopeReference?: string;

  uploadId?: string;
  /** Image annotation: original image path */
  imagePath?: string;
  /** Image annotation: mask image path */
  maskPath?: string;
  /** Image annotation: preview URL for tooltip */
  imagePreviewUrl?: string;
  /** Image annotation: mask preview URL (data URL) for tooltip spotlight overlay */
  maskPreviewUrl?: string;
}

/**
 * 构建显示文本，包含行号（如果有的话）
 */
function buildDisplayText(attrs: MentionNodeAttrs): string {
  const { title, startLine, endLine, mtimeMs } = attrs;
  if (startLine !== undefined && startLine !== null && endLine !== undefined && endLine !== null) {
    return `${title}:${startLine}-${endLine}`;
  }
  if (startLine !== undefined && startLine !== null) {
    return `${title}:${startLine}`;
  }
  return title + (mtimeMs ? mtimeMs : '');
}

const MentionInlineNode = observer((props: ReactNodeViewProps) => {
  const { deleteNode, editor } = props;
  const nodeAttrs = props.node.attrs as MentionNodeAttrs;
  const uploadController = useAttachmentUploadController();
  const uploadStatus = nodeAttrs.uploadId
    ? uploadController?.uploads.get(nodeAttrs.uploadId)
    : undefined;
  const isUploading = uploadStatus?.phase === 'pending' || uploadStatus?.phase === 'uploading';
  const uploadFailed = uploadStatus?.phase === 'error';
  const isFileNode = !nodeAttrs.type || nodeAttrs.type === 'fs';
  const isConflictNode = nodeAttrs.type === 'conflict';
  const isTaskNode = nodeAttrs.type === 'task';
  const isPlanNode = nodeAttrs.type === 'plan';
  const isSkillNode = nodeAttrs.type === 'skill';
  const isProjectNode = nodeAttrs.type === 'project';
  const isElementNode = nodeAttrs.type === 'element';
  const isKnowledgeNode = nodeAttrs.type === 'knowledge';
  const isKnowledgeScopeNode = nodeAttrs.type === 'knowledge_scope';
  const isImageAnnotationNode = nodeAttrs.type === 'image-annotation';
  const isTerminalNode =
    nodeAttrs.type === 'terminal' || (isFileNode && nodeAttrs.text?.startsWith('terminal://'));
  const hasLineRange = nodeAttrs.startLine !== undefined && nodeAttrs.startLine !== null;
  const isClickable =
    (isFileNode && !nodeAttrs.isDirectory && !isTerminalNode) ||
    isConflictNode ||
    isPlanNode ||
    isKnowledgeNode;
  const isEditable = editor.isEditable;

  const getPrefixIcon = () => {
    if (isConflictNode) {
      return <GitMergeIcon size={12} className='text-warning-500' />;
    }
    if (isTaskNode) {
      return <TodoIcon size={12} className='text-primary-500' />;
    }
    if (isPlanNode) {
      return <DocumentIcon size={12} className='text-black-clear-65-v2' />;
    }
    if (isSkillNode) {
      return <SidebarSkillsIcon size={12} className='text-black-clear-65-v2' />;
    }
    if (isTerminalNode) {
      return <TerminalIcon size={12} className='text-clear-700' />;
    }
    if (isProjectNode) {
      return <Folder2Icon size={12} className='text-[#F79E42]' />;
    }
    if (isElementNode) {
      return <SelectModeIcon size={12} />;
    }
    if (isKnowledgeNode) {
      return <DocumentIcon size={12} className='text-brand-500' />;
    }
    if (isKnowledgeScopeNode) {
      const scope = decodeKnowledgeScopeReference(nodeAttrs.knowledgeScopeReference)?.scope;
      return scope === 'document' ? (
        <DocumentIcon size={12} className='text-brand-500' />
      ) : (
        <Folder2Icon size={12} className='text-brand-500' />
      );
    }
    if (isImageAnnotationNode) {
      return <LassoSelectIcon size={12} className='text-[#0cba8c]' />;
    }
    if (isFileNode) {
      return (
        <FileIcon path={nodeAttrs.text} size={12} isDirectory={nodeAttrs.isDirectory ?? false} />
      );
    }
    return <RobotIcon size={12} className='text-black-clear-65-v2' />;
  };

  const displayText = buildDisplayText(nodeAttrs);
  const uploadStatusText = (() => {
    if (uploadStatus?.phase === 'uploading') return `(${uploadStatus.percent}%)`;
    if (uploadStatus?.phase === 'pending') return '(queued)';
    if (uploadFailed) return '(failed)';
    return '';
  })();

  // For project nodes, split title into project name (primary) and workspace label (secondary)
  // Strip legacy parentheses format e.g. "(fixbug)" → "fixbug"
  const projectSecondaryText = (() => {
    if (!isProjectNode) return undefined;
    // Try to get from title (new format: "ProjectName WorkspaceLabel")
    if (nodeAttrs.title && nodeAttrs.text) {
      const raw = nodeAttrs.title.slice(nodeAttrs.text.length).trim();
      if (raw) return raw.replace(/^\((.+)\)$/, '$1');
    }
    // Fallback for old data: derive from workspaceName
    // base type workspace name is 'base', show 'Base'; others show their name
    if (nodeAttrs.workspaceName) {
      return nodeAttrs.workspaceName === 'base' ? 'Base' : nodeAttrs.workspaceName;
    }
    return undefined;
  })();
  const primaryText = isProjectNode ? nodeAttrs.text : displayText;

  const handleClick = async () => {
    //console.log(nodeAttrs, 'nodeAttrs');
    if (!isClickable) return;

    if (isKnowledgeNode) {
      const reference = decodeKnowledgeReference(nodeAttrs.knowledgeReference);
      if (!reference) return;
      appController.router?.openKnowledge?.(reference.deepLink, reference.title);
      return;
    }
    if (isKnowledgeScopeNode) {
      const reference = decodeKnowledgeScopeReference(nodeAttrs.knowledgeScopeReference);
      return reference?.breadcrumb.join(' / ') || nodeAttrs.title;
    }

    const project = appController.activeProject;
    if (!project) return;
    if (isConflictNode) {
      const context = createTabContextFromProject(project);
      project.activeSessionLayout.openConflictEditorInEditor(nodeAttrs.text, context);
    } else if (isPlanNode && nodeAttrs.planId && nodeAttrs.sessionId) {
      let session = null;
      for (const workspace of project.workspaces) {
        const found = workspace.sessions.find(s => s.id === nodeAttrs.sessionId);
        if (found) {
          session = found;
          break;
        }
      }

      const activeWorkspace = project.activeWorkspace;
      if (!activeWorkspace) return;

      const layout = project.activeSessionLayout;
      layout.openPanelByType('detailPanel');
      layout.setDetailPanelActiveTab('editor');

      const services = workspaceContainerRegistry.get(activeWorkspace.key);
      if (!services) return;

      const { editorService } = services;
      const defaultGroup = editorService.getOrCreateGroup('default');

      const planInput = new PlanEditorInput({
        toolReqId: nodeAttrs.planId,
        sessionId: nodeAttrs.sessionId,
        markdown: nodeAttrs.selectContent ?? '',
        editable: false,
        title: nodeAttrs.title,
        projectId: session?.projectId ?? project.id,
        projectSource: project.sourceKind,
        workingDir: session?.workingDir ?? activeWorkspace.path,
        workspaceId: editorService.workspaceId,
        sourcePath: nodeAttrs.path,
      });
      const existingTab = defaultGroup.tabs.find(tab => tab.input.matches(planInput));
      if (existingTab) {
        defaultGroup.replaceEditor(existingTab.input, planInput);
        defaultGroup.setActiveEditorByInput(planInput);
      } else {
        await defaultGroup.openEditor(planInput);
      }
    } else {
      project.activeSessionLayout.openFileEditorTab(
        nodeAttrs.text,
        nodeAttrs.startLine,
        nodeAttrs.endLine,
      );
    }
  };

  const getTooltipContent = () => {
    if (isConflictNode) {
      return `${t`Open conflict editor:`} ${nodeAttrs.text}`;
    }
    if (isTaskNode) {
      return nodeAttrs.title;
    }
    if (isPlanNode) {
      return (
        nodeAttrs.title +
        (nodeAttrs.mtimeMs ? nodeAttrs.mtimeMs : '') +
        (hasLineRange ? ` (L${nodeAttrs.startLine}-${nodeAttrs.endLine})` : '')
      );
    }
    if (isProjectNode) {
      return nodeAttrs.title;
    }
    if (isElementNode) {
      const content = nodeAttrs.selectContent;
      if (!content) return nodeAttrs.title;
      // Only show the header lines (Selected Element / Selector / Text),
      // drop Styles and HTML sections which are too verbose for a tooltip.
      const stopAt = content.search(/\n\*\*Styles:\*\*|\n\*\*HTML:\*\*/);
      return stopAt === -1 ? content : content.slice(0, stopAt);
    }
    if (isKnowledgeNode) {
      const reference = decodeKnowledgeReference(nodeAttrs.knowledgeReference);
      if (!reference) return nodeAttrs.title;
      return getKnowledgeQuoteSummary(reference) || reference.title;
    }
    if (isImageAnnotationNode) {
      return `Image: ${nodeAttrs.imagePath ?? nodeAttrs.text}`;
    }
    if (isFileNode) {
      return (
        nodeAttrs.text + (hasLineRange ? ` (L${nodeAttrs.startLine}-${nodeAttrs.endLine})` : '')
      );
    }
    return (nodeAttrs.description || nodeAttrs.text) + (nodeAttrs.mtimeMs ? nodeAttrs.mtimeMs : '');
  };

  return (
    <NodeViewWrapper
      as='span'
      className={isKnowledgeNode || isKnowledgeScopeNode ? 'mx-[2px] align-middle' : 'align-middle'}
      data-mention-element
      data-text={nodeAttrs.text}
      data-title={nodeAttrs.title}
      data-type={nodeAttrs.type}
      data-color={nodeAttrs.color}
      data-description={nodeAttrs.description}
      data-is-directory={nodeAttrs.isDirectory}
      data-start-line={nodeAttrs.startLine}
      data-end-line={nodeAttrs.endLine}
      data-session-id={nodeAttrs.sessionId}
      data-plan-id={nodeAttrs.planId}
      data-terminal-id={nodeAttrs.terminalId}
      data-project-id={nodeAttrs.projectId}
      data-workspace-id={nodeAttrs.workspaceId}
      data-workspace-name={nodeAttrs.workspaceName}
      data-project-path={nodeAttrs.projectPath}
      data-branch={nodeAttrs.branch}
      data-path={nodeAttrs.path}
      data-start-pos={nodeAttrs.startPos}
      data-end-pos={nodeAttrs.endPos}
      data-select-content={nodeAttrs.selectContent}
      data-mtime-ms={nodeAttrs.mtimeMs}
      data-knowledge-reference={nodeAttrs.knowledgeReference}
      data-knowledge-scope-reference={nodeAttrs.knowledgeScopeReference}
      data-image-path={nodeAttrs.imagePath}
      data-mask-path={nodeAttrs.maskPath}
      data-image-preview-url={nodeAttrs.imagePreviewUrl}
      data-mask-preview-url={nodeAttrs.maskPreviewUrl}
    >
      <Tooltip
        isDismissable={false}
        content={
          isElementNode || isKnowledgeNode || isKnowledgeScopeNode ? (
            <pre className='max-w-[400px] text-[11px] whitespace-pre-wrap break-all font-sans'>
              {getTooltipContent()}
            </pre>
          ) : isImageAnnotationNode && (nodeAttrs.maskPreviewUrl || nodeAttrs.imagePreviewUrl) ? (
            <span className='inline-block leading-none'>
              <img
                src={nodeAttrs.maskPreviewUrl || nodeAttrs.imagePreviewUrl}
                alt={nodeAttrs.title}
                className='block max-w-[300px] max-h-[200px] rounded'
              />
            </span>
          ) : (
            <div className='max-w-[400px] break-all'>{getTooltipContent()}</div>
          )
        }
        classNames={{ base: 'pointer-events-none' }}
        placement='top'
        delay={500}
        closeDelay={0}
      >
        <span onClick={handleClick}>
          <InlineNode
            prefix={getPrefixIcon()}
            text={primaryText}
            secondaryText={projectSecondaryText}
            trailingText={uploadStatusText}
            clickable={isClickable}
            onDelete={
              isEditable
                ? () => {
                    if (nodeAttrs.uploadId && uploadController && (isUploading || uploadFailed)) {
                      uploadController.cancelUpload(nodeAttrs.uploadId, editor);
                      return;
                    }
                    deleteNode();
                  }
                : undefined
            }
            className={
              [
                isKnowledgeNode || isKnowledgeScopeNode
                  ? 'border-border-clear-10-6-v2 bg-black-clear-4-v2 transition-colors hover:bg-black-clear-6-v2'
                  : '',
                uploadFailed
                  ? 'ring-1 ring-danger-400'
                  : isUploading
                    ? 'opacity-70'
                    : '',
              ]
                .filter(Boolean)
                .join(' ') || undefined
            }
          />
        </span>
      </Tooltip>
    </NodeViewWrapper>
  );
});

export const MentionElement = createSuggestionElement({
  name: 'mention',
  prefix: '@',
  className: 'text-blue-500',
  nodeIdentityAttribute: 'data-mention-element',
  dataAttrs: [
    'text',
    'title',
    'type',
    'color',
    'description',
    'agentType',
    'isDirectory',
    'startLine',
    'endLine',
    'sessionId',
    'planId',
    'skillId',
    'scope',
    'terminalId',
    'projectId',
    'workspaceId',
    'workspaceName',
    'projectPath',
    'branch',
    'path',
    'startPos',
    'endPos',
    'selectContent',
    'mtimeMs',
    'knowledgeReference',
    'knowledgeScopeReference',
    'uploadId',
    'imagePath',
    'maskPath',
    'imagePreviewUrl',
    'maskPreviewUrl',
  ],
  reactElement: MentionInlineNode,
});
