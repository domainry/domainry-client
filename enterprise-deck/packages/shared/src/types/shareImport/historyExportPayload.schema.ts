import { z } from 'zod';

/**
 * History export payload schema, aligned with the `conversation_messages` and
 * `checkpoints` tables in packages/core/src/database/schema.ts.
 *
 * Field names MUST stay in sync with the DB schema; orchestrator transports
 * this payload verbatim as `json.RawMessage`, so this file is the single
 * source of truth for both the frontend renderer and the container importer.
 */

/** Mirrors MessageSource in packages/shared/src/types/message.ts */
export const HistoryMessageSourceSchema = z.enum(['user', 'agent', 'status']);

/** Body is intentionally opaque here; the renderer/agent layer interprets it. */
export const HistoryMessageBodySchema = z.unknown();

/** Mirrors conversationMessages row (subset that is safe to persist on import). */
export const HistoryMessageSchema = z.object({
  /** Stable id from source DB; used as React key in the preview tab. */
  msgId: z.number().int().optional(),
  source: HistoryMessageSourceSchema,
  body: HistoryMessageBodySchema,
  /** Will be remapped on import. */
  checkpointId: z.string().optional().nullable(),
  metadata: z.unknown().optional().nullable(),
  /** Unix ms. */
  timestamp: z.number().int().optional().nullable(),
});

/** Mirrors checkpoints row. */
export const HistoryCheckpointSchema = z.object({
  /** Old checkpointId from source session; will be remapped. */
  id: z.string(),
  sessionId: z.string().optional().nullable(),
  messageId: z.number().int().optional().nullable(),
  userMessage: z.string().optional().nullable(),
  fileChangesCount: z.number().int().optional().nullable(),
  gitRef: z.string().optional().nullable(),
  gitCommit: z.string().optional().nullable(),
  /** Unix ms. */
  createdAt: z.number().int().optional().nullable(),
  metadata: z.unknown().optional().nullable(),
});

/**
 * The top-level payload exported by the orchestrator share/template pipeline.
 * Other fields produced by orchestrator (shareMeta / session / resourceRefs /
 * renderSummary) are not consumed by the importer and therefore not modelled
 * here; we accept extras via `.passthrough()` to keep forwards-compat.
 */
export const HistoryExportPayloadSchema = z
  .object({
    schemaVersion: z.literal(1),
    messages: z.array(HistoryMessageSchema),
    checkpoints: z.array(HistoryCheckpointSchema).default([]),
  })
  .passthrough();

export type HistoryMessage = z.infer<typeof HistoryMessageSchema>;
export type HistoryCheckpoint = z.infer<typeof HistoryCheckpointSchema>;
export type HistoryExportPayload = z.infer<typeof HistoryExportPayloadSchema>;
