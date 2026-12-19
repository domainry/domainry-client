import type { AgentWorkingTreeUserSteerMessage } from '@verdent/shared';
import { useMemoizedFn } from 'ahooks';
import { observer } from 'mobx-react-lite';
import { openUrlInPreview } from '../../../../MobileHtmlPreview/openUrlInPreview';
import { EditorController } from '../../../../RichTextEditor';
import { useOwnedEditorController } from '../../../../RichTextEditor/useOwnedEditorController';
import { useChatMessageContext } from '../../../hooks/useChatMessageContext';
import { HighlightableSurface } from '../messageHighlight';
import { UserMessage } from '../user-message/UserMessage';
import { UserMessageOperationBar } from '../user-message/UserMessageOperationBar';
import { AssistantTurnHeader } from './AssistantTurnHeader';

interface RunningSteerMessageItemProps {
  message: AgentWorkingTreeUserSteerMessage;
  isActivelyStreaming?: boolean;
}

export const RunningSteerMessageItem = observer<RunningSteerMessageItemProps>(
  ({ message, isActivelyStreaming = false }) => {
    const { project, workspace, openUrlPreview } = useChatMessageContext();
    const editorController = useOwnedEditorController(
      () =>
        new EditorController({
          readonly: true,
          projectId: project.id,
          imageRestoreTransport: project.transport,
          useMessage: message.message,
          onOpenMessageLink: href =>
            (openUrlPreview ?? openUrlInPreview)({
              url: href,
              projectRef: project.ref,
              workspacePath: workspace.path,
            }),
          extensions: {
            slashCommand: { enable: true, getProjectCommandsDir: () => '' },
            mention: {
              enable: true,
              context: { getWorkingDir: () => '', getProjectId: () => undefined },
            },
          },
        }),
      [project.key, workspace.path, openUrlPreview, message.msgId],
    );

    const handleCopy = useMemoizedFn(async () => {
      const copyController = new EditorController({
        readonly: true,
        projectId: project.id,
        imageRestoreTransport: project.transport,
        extensions: {
          slashCommand: { enable: true, getProjectCommandsDir: () => '' },
          mention: {
            enable: true,
            context: { getWorkingDir: () => '', getProjectId: () => undefined },
          },
        },
      });
      await copyController.restoreFromUserMessage(message.message, project.id);
      await copyController.copyToClipboard();
      copyController.destroy();
    });

    if (!editorController) return null;

    return (
      <div
        className='flex w-full flex-col'
        style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}
      >
        <div className='flex w-full justify-end'>
          <div className='group relative max-w-[90%] flex flex-col items-end gap-0'>
            <div className='relative max-w-full'>
              <HighlightableSurface
                surface={
                  typeof message.msgId === 'number'
                    ? { type: 'user-bubble', messageId: message.msgId }
                    : null
                }
                asChild
              >
                <UserMessage controller={editorController} hoverHighlight={false} />
              </HighlightableSurface>
            </div>
            <div className='flex w-full items-center'>
              <div className='ml-auto'>
                <UserMessageOperationBar onCopy={handleCopy} timestamp={message.timestamp} />
              </div>
            </div>
          </div>
        </div>
        <div className='flex w-full justify-start pt-3' data-steer-assistant-header>
          <AssistantTurnHeader isActivelyStreaming={isActivelyStreaming} />
        </div>
      </div>
    );
  },
);
