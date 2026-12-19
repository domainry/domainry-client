import { t } from '@lingui/core/macro';

import { toastController } from '@/components/Toast';

import { appController } from '../../models/AppController';
import { streamService } from '../../services/IPCService';
import { UploadStage, uploadProgressStore } from '../../stores/UploadProgressStore';

// ---------------------------------------------------------------------------
// uploadCheckpointWithProgress — 把 feedback 提交后的"上传 checkpoint diff +
// 进度条"流程从主组件里抽出来，避免 Feedback / FeedbackBody 超 140 行硬约束。
// 行为完全等价于原 Feedback.tsx 内联实现。
// ---------------------------------------------------------------------------

interface Args {
  messageContent: string;
  imagesBuffer: { type: string; data: Uint8Array }[];
  sessionId?: string;
  workingDir: string;
}

export async function uploadCheckpointWithProgress({
  messageContent,
  imagesBuffer,
  sessionId,
  workingDir,
}: Args): Promise<void> {
  if (!sessionId) {
    toastController.error({ title: 'Open a task before uploading logs' });
    return;
  }

  try {
    const now = new Date();
    const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
    const emailPrefix = 'local';
    const cleanUsername = emailPrefix.replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 20);
    const uploadSessionId = `${cleanUsername}_${dateStr}`;

    const stream = streamService.benchmark.generateAndUploadCheckpointDiff({
      msgId: 0,
      sessionId,
      uploadSessionId,
      checkpointId: '',
      workingDir,
      description: messageContent,
      userKey: '',
      userQuery: '',
      attachments: imagesBuffer.map((img, index) => ({
        name: `${img.type.startsWith('video/') ? 'video' : 'image'}_${Date.now()}_${index}.${img.type.split('/')[1]}`,
        data: Array.from(img.data),
        type: img.type,
      })),
    });

    uploadProgressStore.startUpload(() => stream.cancel());

    for await (const progress of stream) {
      uploadProgressStore.updateProgress(
        progress.stage as UploadStage,
        progress.progress,
        progress.message || '',
      );
    }
    uploadProgressStore.complete();
    toastController.success({ title: t`Logs uploaded` });
  } catch (error) {
    console.error('[Feedback] Logs upload failed:', error);
    uploadProgressStore.fail(error instanceof Error ? error.message : 'Upload failed');
    toastController.error({ title: t`Logs upload failed` });
  }
}
