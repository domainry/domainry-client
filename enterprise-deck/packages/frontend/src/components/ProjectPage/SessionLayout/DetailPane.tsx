/**
 * DetailPane - Project detail pane backed by the workspace editor.
 */

import { observer } from 'mobx-react-lite';
import type { ProjectModel } from '../../../models/ProjectModel';
import type { WorkspaceModel } from '../../../models/WorkspaceModel';
import { logTransportTrace } from '../../../services/transportDebug';
import { RawTab } from '../../DetailPanel/tabs/RawTab';
import { VibeTab } from '../../DetailPanel/tabs/VibeTab';
import { EditorGroupView } from '../../FileEditor/workspace/EditorGroupView';
import { useWorkspaceEditorOptional } from '../../FileEditor/workspace/useWorkspaceEditor';
import {
  useWorkspaceEditor,
  WorkspaceEditorProvider,
} from '../../FileEditor/workspace/WorkspaceEditorProvider';
import { PaneHeader } from './PaneHeader';

export interface DetailPaneProps {
  project: ProjectModel;
  /** Optional explicit workspace; when omitted, falls back to project.activeWorkspace. */
  workspace?: WorkspaceModel;
  editorGroupId?: string;
  dragHandleProps?: Record<string, unknown>;
  onClose: () => void;
  fileTreeVisible?: boolean;
  onToggleFileTree?: () => void;
  fileTreeTogglePlacement?: 'actions' | 'tabbar';
}

/**
 * 外层组件：负责检测当前是否已有 WorkspaceEditorProvider 上下文
 * 如果没有，或上下文的 workspaceId 与目标不一致，则包裹一个新的 Provider
 */
export const DetailPane = observer((props: DetailPaneProps) => {
  const { project } = props;
  const workspace = props.workspace ?? project.activeWorkspace;

  // 1. 检测当前是否已经在 WorkspaceEditorProvider 包裹内
  const context = useWorkspaceEditorOptional();

  // 2. 如果没有 workspace，直接返回 null 并打印错误
  if (!workspace) {
    console.error('[DetailPane] No active workspace found, cannot render editor:', {
      projectId: project.id,
      projectPath: project.path,
    });
    return null;
  }

  // 3. 如果已有上下文且上下文 workspaceId / transport 与目标一致，直接渲染内部组件
  if (
    context &&
    context.editorService.workspaceId === workspace.id &&
    context.editorService.modelTransport === workspace.transport &&
    context.editorService.modelEventSource === workspace.eventSource &&
    context.editorService.projectSource === project.sourceKind
  ) {
    return <DetailPaneInner {...props} workspace={workspace} />;
  }

  if (context && context.editorService.workspaceId === workspace.id) {
    logTransportTrace('DetailPane.contextTransportMismatch', {
      projectId: project.id,
      workspaceId: workspace.id,
      workspaceKey: workspace.key,
      currentTransport: context.editorService.modelTransport,
      transport: workspace.transport,
    });
  }

  // 4. 否则就地包裹 Provider，确保使用正确 workspaceId 注册 services
  return (
    <WorkspaceEditorProvider
      workspaceId={workspace.id}
      servicesKey={workspace.key}
      workingDir={workspace.path}
      projectId={project.id}
      restoreState={true}
      transport={workspace.transport}
      eventSource={workspace.eventSource}
      projectSource={project.sourceKind}
    >
      <DetailPaneInner {...props} workspace={workspace} />
    </WorkspaceEditorProvider>
  );
});

/**
 * 内层组件：实际的渲染逻辑，依赖 WorkspaceEditorProvider 提供的上下文
 */
const DetailPaneInner = observer((props: DetailPaneProps & { workspace: WorkspaceModel }) => {
  const {
    project,
    workspace,
    dragHandleProps = {},
    onClose,
    fileTreeVisible,
    onToggleFileTree,
    fileTreeTogglePlacement,
    editorGroupId = 'default',
  } = props;
  const session = project.activeSession;
  const workingDir = workspace.path;
  const layoutModel = workspace.layout;

  const { editorService } = useWorkspaceEditor();
  const editorGroup = editorService.getOrCreateGroup(editorGroupId);

  const renderEditor = () => {
    return (
      <EditorGroupView
        editorGroup={editorGroup}
        groupId={editorGroupId}
        allowFileDrop={editorGroupId === 'default'}
        workingDir={workingDir}
        projectId={project.id}
        allowLocalOpenWith={project.sourceKind === 'local' && project.type !== 'remote'}
        layoutModel={layoutModel}
        onFileChange={filePath => layoutModel.selectFile(filePath)}
        onClose={onClose}
        fileTreeVisible={fileTreeVisible}
        onToggleFileTree={onToggleFileTree}
        fileTreeTogglePlacement={fileTreeTogglePlacement}
      />
    );
  };

  const renderRaw = () => {
    if (!session) return null;
    return <RawTab sessionId={session.id} session={session} />;
  };

  const renderVibe = () => {
    if (!session) return null;
    return <VibeTab sessionId={session.id} />;
  };

  return (
    <div className='flex flex-col relative h-full'>
      {layoutModel.detailPanelActiveTab !== 'editor' && (
        <PaneHeader
          dragHandleProps={dragHandleProps}
          onClose={onClose}
          title={
            layoutModel.detailPanelActiveTab.slice(0, 1).toUpperCase() +
            layoutModel.detailPanelActiveTab.slice(1)
          }
        />
      )}
      <div className='flex-1 overflow-hidden'>
        {layoutModel.detailPanelActiveTab === 'editor' && renderEditor()}
        {layoutModel.detailPanelActiveTab === 'raw' && renderRaw()}
        {layoutModel.detailPanelActiveTab === 'vibe' && renderVibe()}
      </div>
    </div>
  );
});
