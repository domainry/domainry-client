import { z } from 'zod';

/**
 * Runtime configuration carried by a template, used to programmatically start
 * a preview after importing. Operators fill these on the template management
 * backend; the container side trusts only what passes this schema.
 */
export const RunConfigSchema = z.object({
  /** Shell command to launch the preview, e.g. "pnpm dev". Wrapped in `bash -lc`. */
  startCommand: z.string().min(1).max(256).optional(),
  /** Working directory relative to the workspace root. Defaults to '.'. */
  workingDir: z.string().max(256).optional(),
  /** Preview port for building previewPath. */
  previewPort: z.number().int().min(1).max(65535).optional(),
});

export type RunConfig = z.infer<typeof RunConfigSchema>;
