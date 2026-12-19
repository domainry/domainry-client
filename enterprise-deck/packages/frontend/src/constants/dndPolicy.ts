/**
 * 拖拽策略常量和消息模板
 * 统一管理文件拖拽的限制和提示文案
 */

import { t } from '@lingui/core/macro';

// Custom MIME types for drag-and-drop
export const DND_MIME_TYPES = {
  FILE_EXPLORER_PATH: 'application/x-file-explorer-path',
  PROJECT: 'application/x-verdent-project',
  TASK: 'application/x-verdent-task',
} as const;

export interface ProjectDragData {
  projectId: number;
  name: string;
  path: string;
  workspaceId?: string;
  workspaceName?: string;
  workspaceType?: string;
  branch?: string;
}

export interface TaskDragData {
  taskId: string;
  name: string;
  projectId: number;
  projectName: string;
}

// 拖拽策略常量
export const DND_LIMITS = {
  // 文件大小限制：单文件 300MB
  MAX_FILE_SIZE_BYTES: 300 * 1024 * 1024,
  MAX_FILE_SIZE_MB: 300,

  // 数量限制
  MAX_IMAGES: 6,
  MAX_MENTIONS: 50,
  MAX_DROP_TOTAL: 10, // 单次拖拽总数限制
  // 素材拆分/风格选择 gallery 一次最多发送的图片数量。
  // 上限高于 MAX_IMAGES，因为这条路径走 button 触发、来源是已生成的本地素材，
  // 不会走拖拽链路，业务允许一次提交更多。
  MAX_GALLERY_IMAGES: 20,

  // 消息显示限制
  MAX_DISPLAY_FILENAMES: 5, // 错误消息中最多显示的文件名数量

  // 文本长度限制 (132K tokens ≈ 400K 字符)
  MAX_TEXT_LENGTH: 400000,
  MAX_TEXT_TOKENS: 132000,
} as const;

// 支持的图片类型
export const SUPPORTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
] as const;

// Video types accepted only by entries that explicitly opt in (currently the
// Feedback dialog). The chat input keeps its image-only contract.
export const SUPPORTED_VIDEO_TYPES = ['video/mp4'] as const;

/**
 * Whether an attachment must be handled with video semantics: skip image
 * compression, preview through <video>, and use a `video` file name prefix.
 * Matches on the `video/` prefix rather than the accept whitelist so restored
 * attachments render correctly too.
 */
export function isVideoAttachmentType(type: string | undefined): boolean {
  return Boolean(type?.startsWith('video/'));
}

// 消息模板函数
export const DND_MESSAGES = {
  // 文件大小超限消息
  fileSizeExceeded: (fileNames: string[], sizeLimitMB: number) => {
    const displayNames = fileNames.slice(0, DND_LIMITS.MAX_DISPLAY_FILENAMES);
    const remainingCount = fileNames.length - displayNames.length;

    let fileList = `"${displayNames.join('", "')}"`;
    if (remainingCount > 0) {
      fileList += t`, and ${remainingCount} more`;
    }

    const description =
      fileNames.length === 1
        ? t`File ${fileList} exceeds the maximum limit of ${sizeLimitMB}MB and cannot be uploaded.`
        : t`Files ${fileList} exceed the maximum limit of ${sizeLimitMB}MB and cannot be uploaded.`;

    return {
      title: t`File Size Exceeded`,
      description,
    };
  },

  // 图片数量超限消息
  tooManyImages: (availableSlots: number, maxCount: number) => ({
    title: availableSlots <= 0 ? t`Maximum Images Reached` : t`Too Many Images`,
    description:
      availableSlots <= 0
        ? t`You can only attach up to ${maxCount} images. Please remove some images before adding new ones.`
        : t`You can only add ${availableSlots} more image(s). Maximum limit is ${maxCount} images.`,
  }),

  // Mention数量超限消息
  tooManyMentions: (availableSlots: number, maxCount: number) => ({
    title: availableSlots <= 0 ? t`Maximum Mentions Reached` : t`Too Many Files (Mentions)`,
    description:
      availableSlots <= 0
        ? t`You can only attach up to ${maxCount} files. Please remove some before adding new ones.`
        : t`You can only add ${availableSlots} more file(s). Maximum limit is ${maxCount} files.`,
  }),

  // 单次拖拽总数超限消息
  tooManyFilesInDrop: (maxTotal: number) => ({
    title: t`Too Many Files to Drop`,
    description: `${t`You can only drop up to`} ${maxTotal} ${t`files at a time.`}`,
  }),

  // 文件夹拖拽不支持
  directoryDropNotSupported: () => ({
    title: t`Folder Drop Not Supported`,
    description: t`Dragging folders is not supported. Please drop individual files instead.`,
  }),

  // 不支持的文件格式消息
  unsupportedFileFormat: (fileExtensions: string[]) => {
    // Remove duplicates and format extensions
    const uniqueExtensions = Array.from(new Set(fileExtensions))
      .filter(ext => ext && ext.length > 0)
      .map(ext => (ext.startsWith('.') ? ext : `.${ext}`));

    if (uniqueExtensions.length === 0) {
      return {
        title: t`Unsupported File Format`,
        description: t`This file format is not supported at the moment.`,
      };
    }

    const extensionList = uniqueExtensions.join(', ');
    const description =
      uniqueExtensions.length === 1
        ? t`${extensionList} file isn't supported at the moment.`
        : t`${extensionList} files aren't supported at the moment.`;

    return {
      title: t`Unsupported File Format`,
      description,
    };
  },

  textTooLong: (currentLength: number, maxTokens: number) => ({
    title: t`Message Too Long`,
    description: t`Your message exceeds the token limit. Please shorten your message.`,
  }),
} as const;

// 验证函数
export const DND_VALIDATORS = {
  // 检查文件大小是否超限
  isFileSizeValid: (file: File): boolean => {
    return file.size <= DND_LIMITS.MAX_FILE_SIZE_BYTES;
  },

  // 检查是否为支持的图片类型
  isSupportedImageType: (file: File): boolean => {
    return (SUPPORTED_IMAGE_TYPES as readonly string[]).includes(file.type);
  },

  // 检查单次拖拽总数是否超限
  isDropTotalValid: (totalCount: number): boolean => {
    return totalCount <= DND_LIMITS.MAX_DROP_TOTAL;
  },

  // 检查文本长度是否超限
  isTextLengthValid: (text: string): boolean => {
    return text.length <= DND_LIMITS.MAX_TEXT_LENGTH;
  },
} as const;
