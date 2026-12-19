import { z } from 'zod';

/**
 * Input for `projectTemplate.import` subscription.
 *
 * Templates are now sourced from a public CDN manifest
 * (`https://cdn.verdent.ai/builtin-templates/manifest.json`). The renderer
 * pulls a manifest item and forwards `zipUrl` / `metadata` to this stream so
 * the core service no longer issues any orchestrator detail fetch.
 */
export const ProjectTemplateImportInputSchema = z.object({
  templateId: z.string().min(1),
  zipUrl: z.string().url(),
  userId: z.string().min(1),
  parentDir: z.string().min(1).optional(),
  projectName: z.string().min(1).optional(),
  title: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export type ProjectTemplateImportInput = z.infer<typeof ProjectTemplateImportInputSchema>;

/**
 * Coarse-grained stages emitted by the import orchestrator.
 *
 * The renderer maps `stage` to localized status copy and reacts to the
 * terminal `done` / `error` events.
 */
export const PROJECT_TEMPLATE_IMPORT_STAGES = [
  'wait-container-ready',
  'fetch-detail',
  'create-project',
  'download',
  'extract',
  'import-history',
  'start-preview',
  'preview-ready',
  'done',
  'error',
] as const;

export type ProjectTemplateImportStage = (typeof PROJECT_TEMPLATE_IMPORT_STAGES)[number];

export const ProjectTemplateImportEventSchema = z.object({
  stage: z.enum(PROJECT_TEMPLATE_IMPORT_STAGES),
  message: z.string(),
  projectId: z.number().int().positive().optional(),
  workspaceId: z.string().min(1).optional(),
  sessionId: z.string().optional(),
  sessionName: z.string().optional(),
  startCommand: z.string().optional(),
  previewUrl: z.string().optional(),
  error: z
    .object({
      code: z.string(),
      message: z.string(),
    })
    .optional(),
});

export type ProjectTemplateImportEvent = z.infer<typeof ProjectTemplateImportEventSchema>;
