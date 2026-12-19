import { z } from 'zod';

/**
 * RenderSummary is embedded inside HistoryUploadPayload.renderSummary on the
 * wire. It is what the original v2 plan called `CodePreviewPayload` — a
 * container-produced snapshot of the session/workspace shape, used by the
 * gallery / admin UI to render template cards and previews without unpacking
 * the code archive.
 */
export const RenderSummaryEntrySchema = z.object({
  name: z.string(),
  type: z.enum(['dir', 'file']),
  /** file only, bytes */
  size: z.number().int().nonnegative().optional(),
});

export const RenderSummarySchema = z.object({
  schemaVersion: z.literal(1),
  session: z.object({
    id: z.string(),
    name: z.string().nullable(),
    projectId: z.number().int(),
    workspaceId: z.string().nullable(),
    createdAt: z.number().int(),
  }),
  workspace: z.object({
    id: z.string(),
    name: z.string(),
    path: z.string(),
    /** Top-level entries only, hard-capped to 200. */
    rootEntries: z.array(RenderSummaryEntrySchema).max(200),
  }),
  stats: z.object({
    messageCount: z.number().int().nonnegative(),
    checkpointCount: z.number().int().nonnegative(),
    /** Number of top-level entries actually present (pre-truncation). */
    fileCount: z.number().int().nonnegative(),
  }),
});

export type RenderSummaryEntry = z.infer<typeof RenderSummaryEntrySchema>;
export type RenderSummary = z.infer<typeof RenderSummarySchema>;
