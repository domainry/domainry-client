import { z } from 'zod';

import { CreateShareRequestSchema } from './createShareRequest.schema.js';

/**
 * Input to the container tRPC procedure `shareUpload.exportAndUpload`.
 *
 * The frontend only forwards the user's auth token + the orchestrator base
 * origin + the `CreateShareRequest` payload. The container is responsible
 * for:
 *   1. POST {orchestratorBaseUrl}/api/shares to mint shareID + presigned URLs
 *   2. PUT workspace tar.gz to the presigned S3 URL
 *   3. POST /api/shares/{id}/code and /api/shares/{id}/history
 *
 * Keeping the full create-share lifecycle on the backend avoids leaking
 * presigned URLs across RPC boundaries and unifies auth + cleanup ownership.
 */
export const ExportAndUploadInputSchema = z.object({
  /** Orchestrator base origin, e.g. `https://dev-cloud.verdent.ai`. */
  orchestratorBaseUrl: z.string().url(),
  /** User JWT (localStorage `token`) forwarded as Authorization: Bearer ... */
  authToken: z.string().min(1),
  /** Payload for POST {orchestratorBaseUrl}/api/shares. */
  createShareRequest: CreateShareRequestSchema,
});

export const ExportAndUploadOutputSchema = z.object({
  ok: z.literal(true),
  shareID: z.string(),
  codeBytes: z.number().int().nonnegative(),
  historyBytes: z.number().int().nonnegative(),
});

export type ExportAndUploadInput = z.infer<typeof ExportAndUploadInputSchema>;
export type ExportAndUploadOutput = z.infer<typeof ExportAndUploadOutputSchema>;
