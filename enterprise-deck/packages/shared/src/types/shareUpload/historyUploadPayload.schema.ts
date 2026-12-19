import { z } from 'zod';

import {
  HistoryCheckpointSchema,
  HistoryMessageSchema,
} from '../shareImport/historyExportPayload.schema.js';
import { RenderSummarySchema } from './renderSummary.schema.js';

/**
 * Wire shape posted to POST /api/shares/{shareID}/history. The orchestrator
 * rebuilds ShareMeta from the share_links row, so we deliberately do NOT
 * carry it here.
 */
export const HistoryUploadPayloadSchema = z.object({
  session: z.unknown(),
  messages: z.array(HistoryMessageSchema),
  checkpoints: z.array(HistoryCheckpointSchema).default([]),
  resourceRefs: z.array(z.unknown()).optional(),
  renderSummary: RenderSummarySchema,
});

export type HistoryUploadPayload = z.infer<typeof HistoryUploadPayloadSchema>;
