import { z } from 'zod';

/**
 * POST /api/shares/{shareID}/code request body. The orchestrator does not
 * re-download the S3 object; it just records sha256 + size.
 */
export const SubmitCodeRequestSchema = z.object({
  sha256: z.string().regex(/^[0-9a-f]{64}$/, 'sha256 must be 64 lowercase hex chars'),
  sizeBytes: z.number().int().positive(),
});

export const SubmitCodeResponseSchema = z.object({
  artifactId: z.number().int(),
  objectKey: z.string(),
  sha256: z.string(),
  sizeBytes: z.number().int(),
});

export type SubmitCodeRequest = z.infer<typeof SubmitCodeRequestSchema>;
export type SubmitCodeResponse = z.infer<typeof SubmitCodeResponseSchema>;
