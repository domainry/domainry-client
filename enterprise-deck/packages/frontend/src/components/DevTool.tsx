import { Button, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger } from '@verdent/design';
import ColorHash from 'color-hash';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';

import { toastController } from '@/components/Toast';
import type { StatusMessageCode } from '@verdent/shared';
import { appController } from '../models/AppController';
import { ipcService } from '../services/IPCService';
import { appViewModel } from './AppViewModel';

declare const __DEV_BRANCH__: string;

const colorHash = new ColorHash();

interface DevErrorTestSession {
  mockError(code: Exclude<StatusMessageCode, 'success' | 'pending'>): void;
}

function hasDevErrorTestSession(session: unknown): session is DevErrorTestSession {
  return (
    typeof session === 'object' &&
    session !== null &&
    'mockError' in session &&
    typeof session.mockError === 'function'
  );
}

export const DevTool = observer(() => {
  const branch = __DEV_BRANCH__;
  const branchColor = colorHash.hex(branch);
  const [shouldThrowError, setShouldThrowError] = useState(false);

  // Trigger React error to test ErrorBoundary + Sentry reporting
  if (shouldThrowError) {
    throw new Error('Test error from DevTool - ErrorBoundary should catch this');
  }

  return (
    <Dropdown placement='bottom-end'>
      <DropdownTrigger>
        <Button
          size='sm'
          variant='light'
          className='z-0 group relative inline-flex items-center justify-center box-border appearance-none select-none whitespace-nowrap font-normal subpixel-antialiased overflow-hidden tap-highlight-transparent transform-gpu data-[pressed=true]:scale-[0.97] cursor-pointer outline-solid outline-transparent data-[focus-visible=true]:z-10 data-[focus-visible=true]:outline-2 data-[focus-visible=true]:outline-focus data-[focus-visible=true]:outline-offset-2 text-tiny px-2 !gap-0 transition-transform-colors-opacity motion-reduce:transition-none bg-transparent data-[hover=true]:bg-default/40 h-8 rounded font-mono'
          style={{ height: '32px', minHeight: '32px', color: branchColor }}
        >
          {branch}
        </Button>
      </DropdownTrigger>
      <DropdownMenu aria-label='Dev Tools'>
        <DropdownItem
          key='replay'
          onPress={() => {
            // @ts-expect-error - replayMessages is private and only accessible within class 'SessionModel'
            appController.activeProject?.activeSession?.replayMessages?.();
          }}
        >
          Replay Messages
        </DropdownItem>
        <DropdownItem
          key='show-toast'
          onPress={() => {
            toastController.info({
              title: 'Development Tool Demo',
              description:
                'This is a demonstration of the toast notification system with expandable functionality. The toastController supports various types of notifications including info, success, warning, and error messages. Each toast can display both a title and a longer description to provide detailed information to users about application status, actions, or events. This expandable toast allows for better UX by showing only the first part initially, and users can click to expand and see the full content. The expansion is triggered automatically when the description exceeds 100 characters.',
            });
            toastController.error({
              title: 'Error Demo',
              onClick: () => {
                console.log('click');
              },
              description:
                'This is a short error message.This is a short error message.This is a short error message.This is a short error message.',
            });
          }}
        >
          Show Demo Toast
        </DropdownItem>
        <DropdownItem
          key='force-update'
          onPress={async () => {
            try {
              const versionInfo = await ipcService.updater.forceUpdateForDev();
              toastController.success({
                title: 'Mock Update Triggered',
                description: `Simulated update available: v${versionInfo.latest}. Check the update dialog.`,
              });
            } catch (error) {
              toastController.error({
                title: 'Force Update Failed',
                description:
                  error instanceof Error ? error.message : 'Only available in development mode',
              });
            }
          }}
        >
          Force Update
        </DropdownItem>
        <DropdownItem
          key='reset-update-state'
          onPress={async () => {
            try {
              await ipcService.updater.resetDownloadState();
              toastController.success({
                title: 'Update State Reset',
                description: 'Download state and cache cleared successfully.',
              });
            } catch (error) {
              toastController.error({
                title: 'Reset Failed',
                description:
                  error instanceof Error ? error.message : 'Failed to reset update state',
              });
            }
          }}
        >
          Reset Update State
        </DropdownItem>
        <DropdownItem
          key='test-error-codes'
          onPress={() => {
            const session = appController.activeProject?.activeSession;
            if (!session) return;

            const errorCodes: Exclude<StatusMessageCode, 'success' | 'pending'>[] = [
              'stop',
              'interrupt',
              'NETWORK_CONNECTION_ERROR',
              'OPERATION_TIMEOUT',
              'LLM_API_TIMEOUT',
              'LLM_REQ_ERROR',
              'LLM_API_UNAUTHORIZED',
              'LLM_RATE_LIMIT_EXCEEDED',
              'SERVER_ERROR',
              'UNKNOWN_ERROR',
              'GEO_RESTRICTION_ERROR',
              'FORBIDDEN_USER_ERROR',
              'AGENT_DAEMON_CRASHED',
              'LLM_MODEL_TOKEN_LIMIT_EXCEEDED',
              'LLM_MODEL_NOT_FOUND',
              'LLM_CALLS_LIMIT_EXCEEDED',
              'CONTENT_POLICY_BLOCKED',
            ];

            // Test each error code with a small delay
            if (hasDevErrorTestSession(session)) {
              errorCodes.forEach(code => {
                session.mockError(code);
              });
            }
          }}
        >
          Test Error Codes
        </DropdownItem>
        <DropdownItem
          key='test-worktree-name'
          onPress={async () => {
            try {
              const prompt = 'Fix authentication bug in user login flow';
              const result = await ipcService.dev.testWorktreeName(prompt, 3000);
              console.log('=== Worktree Name Generation Test ===');
              console.log('Prompt:', result.prompt);
              console.log('Timeout:', result.timeout, 'ms');
              console.log('Elapsed:', result.elapsed, 'ms');
              console.log('AI Generated:', result.aiName);
              console.log('Fallback Name:', result.fallbackName);
              console.log('Final Name:', result.finalName);
              console.log('====================================');

              toastController.info({
                title: 'Worktree Name Test',
                description: `Final: ${result.finalName} (${result.elapsed}ms). Check console for details.`,
              });
            } catch (error) {
              console.error('Worktree name test failed:', error);
              toastController.error({
                title: 'Worktree Name Test Failed',
                description: error instanceof Error ? error.message : '',
              });
            }
          }}
        >
          Test Worktree Name Generation
        </DropdownItem>

        <DropdownItem
          key='test-git-author-modal'
          onPress={() => {
            const project = appController.activeProject;
            if (!project) {
              toastController.error({
                title: 'No Active Project',
                description: 'Please open a project first',
              });
              return;
            }
            appViewModel.showAddGitAuthorModal(project.id, project.path);
          }}
        >
          Test Git Author Modal
        </DropdownItem>
        <DropdownItem
          key='test-install-git-modal'
          onPress={() => {
            appViewModel.showInstallGitModal();
          }}
        >
          Test Install Git Modal
        </DropdownItem>
        <DropdownItem
          key='test-update-guide-modal'
          onPress={() => {
            appViewModel.showUpdateGuideModal();
          }}
        >
          Test Update Guide Modal
        </DropdownItem>
        <DropdownItem
          key='test-working-info'
          onPress={() => {
            const session = appController.activeProject?.activeSession;
            if (!session) {
              toastController.error({
                title: 'No Active Session',
                description: 'Please open a session first',
              });
              return;
            }
            const groupId = `mock-${Date.now()}`;
            // @ts-expect-error - reduceMessage is private
            session.reduceMessage({
              type: 'agent-stream',
              message: {
                type: 'working_info',
                group_id: groupId,
                timestamp: new Date().toISOString(),
                body: { type: 'compact_start' },
              },
            });

            setTimeout(() => {
              // @ts-expect-error - reduceMessage is private
              session.reduceMessage({
                type: 'agent-stream',
                message: {
                  type: 'working_info',
                  group_id: groupId,
                  timestamp: new Date().toISOString(),
                  body: { type: 'compact_end' },
                },
              });

              // @ts-expect-error - reduceMessage is private
              session.reduceMessage({
                type: 'agent-stream',
                message: {
                  type: 'working_info',
                  group_id: groupId,
                  timestamp: new Date().toISOString(),
                  body: { type: 'retry_by_err' },
                },
              });

              // @ts-expect-error - reduceMessage is private
              session.reduceMessage({
                type: 'agent-stream',
                message: {
                  type: 'working_info',
                  group_id: groupId,
                  timestamp: new Date().toISOString(),
                  body: { type: 'retry_by_network' },
                },
              });

              // @ts-expect-error - reduceMessage is private
              session.reduceMessage({
                type: 'agent-stream',
                message: {
                  type: 'working_info',
                  group_id: groupId,
                  timestamp: new Date().toISOString(),
                  body: { type: 'stream_error', text: 'Connection interrupted' },
                },
              });
            }, 3000);

            toastController.info({
              title: 'Working Info Test',
              description: 'compact_start sent, other messages will be sent after 3s',
            });
          }}
        >
          Test Working Info
        </DropdownItem>
        <DropdownItem
          key='test-error-boundary'
          onPress={() => {
            setShouldThrowError(true);
          }}
          className='text-danger'
        >
          Test ErrorBoundary Error
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );
});
