import { Trans } from '@lingui/react/macro';
import { Message } from '@verdent/design/v2';
import { appController } from '../models/AppController';

type ArchiveTarget = 'manager' | 'project' | 'task';

export function showArchiveSuccessMessage(target: ArchiveTarget): void {
  let messageId: string | null = null;
  const openArchive = () => {
    if (messageId) {
      Message.close(messageId);
    }
    appController.openSettings({
      target: 'archive',
      archiveTab: target === 'manager' ? 'managers' : 'projects',
    });
  };

  const archiveLinkClassName =
    'cursor-pointer text-status-info-info-v2 hover:underline focus-visible:rounded-[2px] focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-1';
  const content =
    target === 'project' ? (
      <Trans>
        Project archived. View it in{' '}
        <button type='button' className={archiveLinkClassName} onClick={openArchive}>
          Archive
        </button>
        .
      </Trans>
    ) : target === 'manager' ? (
      <Trans>
        Manager archived. View it in{' '}
        <button type='button' className={archiveLinkClassName} onClick={openArchive}>
          Archive
        </button>
        .
      </Trans>
    ) : (
      <Trans>
        Task archived. View it in{' '}
        <button type='button' className={archiveLinkClassName} onClick={openArchive}>
          Archive
        </button>
        .
      </Trans>
    );

  messageId = Message.success(content, 6000);
}
