import { z } from 'zod';

import { HistoryExportPayloadSchema } from './historyExportPayload.schema.js';
import { RunConfigSchema } from './runConfig.schema.js';

export const CodeArchiveContentTypeSchema = z.enum([
  'application/x-tar',
  'application/zip',
  'application/gzip',
]);

export type CodeArchiveContentType = z.infer<typeof CodeArchiveContentTypeSchema>;

/** Input for the container-side `shareImport.importToSession` tRPC procedure. */
export const ShareImportInputSchema = z.object({
  /** Pre-signed URL (or any URL the container can reach) for the code archive. */
  codeArchiveUrl: z.string().url(),
  codeArchiveContentType: CodeArchiveContentTypeSchema.optional(),
  historyPayload: HistoryExportPayloadSchema,
  runConfig: RunConfigSchema.optional(),
  /** Display name for the new project; falls back to a derived name. */
  projectName: z.string().min(1).max(120).optional(),
});

export type ShareImportInput = z.infer<typeof ShareImportInputSchema>;

export const ShareImportOutputSchema = z.object({
  projectId: z.number().int(),
  workspaceId: z.string(),
  sessionId: z.string(),
  terminalId: z.string().optional(),
  /** Relative preview path, e.g. "/c/{containerId}/preview/{port}/". */
  previewPath: z.string().optional(),
});

export type ShareImportOutput = z.infer<typeof ShareImportOutputSchema>;
