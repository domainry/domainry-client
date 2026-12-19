import { z } from 'zod';

/**
 * Request body for POST /api/shares (browser -> orchestrator) used by the
 * "Upload Raw Data" flow. Mirrors createHistoryShareRequest in
 * verdent-orchestrator/internal/server/share_handler.go.
 *
 * For this flow we always pin `shareCode: true` so the response carries
 * `upload.codePutUrl`.
 */
export const CreateShareRequestSchema = z.object({
  sessionId: z.string(),
  projectId: z.number().int(),
  workspaceId: z.string(),
  workingDir: z.string(),
  sharePointType: z.enum(['message', 'checkpoint']),
  sharePointId: z.string(),
  checkpointId: z.string(),
  scope: z.string(),
  visibility: z.string(),
  requireLogin: z.boolean(),
  allowFork: z.boolean(),
  shareCode: z.boolean(),
});

export const ShareUploadPathsSchema = z.object({
  codePutUrl: z.string().url().optional(),
  codeObjectKey: z.string().optional(),
  historyPostUrl: z.string().url(),
  expiresAt: z.number().int(),
});

export const ShareMetaLikeSchema = z
  .object({
    shareId: z.string(),
  })
  .passthrough();

export const CreateShareResponseSchema = z.object({
  meta: ShareMetaLikeSchema,
  upload: ShareUploadPathsSchema.optional(),
});

export type CreateShareRequest = z.infer<typeof CreateShareRequestSchema>;
export type CreateShareResponse = z.infer<typeof CreateShareResponseSchema>;
export type ShareUploadPaths = z.infer<typeof ShareUploadPathsSchema>;
