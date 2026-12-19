/**
 * StandaloneEditorPane - Editor pane for Manager-only mode (no project).
 *
 * Renders a full-width EditorGroupView without file tree,
 * using synthetic workspace parameters (projectId=0, workspaceId='manager-standalone').
 *
 * IMPORTANT: This component does NOT wrap its own WorkspaceEditorProvider.
 * The provider is hoisted to the Manager-session branch of ExtensionEditorView
 * so it stays mounted across Task open/close, keeping the editor services
 * and their container stable. Wrapping here would make the services' lifetime
 * tied to StandaloneEditorPane (which unmounts whenever a Task opens), causing
 * the cached services to become detached from the live React tree.
 */

import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef } from 'react';

import { SUBAGENT_EDITOR_GROUP_ID } from '../../../../../services/editor/SubagentEditorInput';
import { EditorGroupView, useWorkspaceEditor } from '../../../../FileEditor/workspace';
import { getGlobalWorkbenchModel } from '../../../WorkbenchModel';
import { ManagerProjectTabBar } from './ManagerProjectTabBar';
import {
  STANDALONE_PROJECT_ID,
  STANDALONE_WORKING_DIR,
  STANDALONE_WORKSPACE_ID,
} from './standaloneEditorIds';

export { STANDALONE_PROJECT_ID, STANDALONE_WORKING_DIR, STANDALONE_WORKSPACE_ID };

export const StandaloneEditorPane = observer(() => {
  const { defaultGroup, editorService } = useWorkspaceEditor();
  const workbenchModel = getGlobalWorkbenchModel();
  const isSubagentEditor =
    workbenchModel.activeDetailRoute?.kind === 'extension-editor' &&
    workbenchModel.activeDetailRoute.editorMode === 'subagent';
  const editorGroupId = isSubagentEditor ? SUBAGENT_EDITOR_GROUP_ID : 'default';
  const editorGroup = isSubagentEditor
    ? editorService.getOrCreateGroup(SUBAGENT_EDITOR_GROUP_ID)
    : defaultGroup;

  // Manager standalone tab has no value without an open file: auto-close it
  // when the editor group becomes empty so the project tab bar disappears.
  // Guard against the first-mount race: on initial mount `tabs.length` can be 0
  // while the file is still loading asynchronously. Only auto-close after we've
  // actually observed at least one open tab and it later drops back to 0.
  const openTabCount = editorGroup.tabs.length;
  const isManagerStandaloneActive = workbenchModel.activeManagerEditorProjectId === null;
  const hadOpenTabRef = useRef(false);
  useEffect(() => {
    hadOpenTabRef.current = false;
  }, [editorGroup]);
  const closeEmptyEditor = useCallback(() => {
    if (isSubagentEditor) {
      const activeRoute = workbenchModel.activeDetailRoute;
      if (activeRoute) {
        workbenchModel.closeExtensionDetailTab(workbenchModel.getDetailTabId(activeRoute));
      }
      return;
    }
    workbenchModel.closeManagerStandaloneEditor();
  }, [isSubagentEditor, workbenchModel]);
  useEffect(() => {
    if (openTabCount > 0) {
      hadOpenTabRef.current = true;
      return;
    }
    if (isManagerStandaloneActive && hadOpenTabRef.current) {
      closeEmptyEditor();
    }
  }, [
    isManagerStandaloneActive,
    isSubagentEditor,
    openTabCount,
    closeEmptyEditor,
    workbenchModel,
  ]);

  return (
    <div className='flex h-full w-full min-h-0 flex-col'>
      <ManagerProjectTabBar model={workbenchModel} />
      <div className='min-h-0 w-full flex-1'>
        <EditorGroupView
          editorGroup={editorGroup}
          groupId={editorGroupId}
          allowFileDrop={!isSubagentEditor}
          workingDir={STANDALONE_WORKING_DIR}
          projectId={STANDALONE_PROJECT_ID}
          allowLocalOpenWith
          onClose={closeEmptyEditor}
        />
      </div>
    </div>
  );
});
