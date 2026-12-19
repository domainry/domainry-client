/**
 * Local TypeScript types for the project-template gallery feature.
 *
 * Wire format matches the public CDN manifest at
 * `https://cdn.verdent.ai/builtin-templates/manifest.json` after the client
 * unwraps `Envelope.data` and maps snake_case → camelCase.
 */
export interface ProjectTemplateI18nEntry {
  title?: string;
  description?: string;
}

export type ProjectTemplateI18n = Record<string, ProjectTemplateI18nEntry>;

export interface ProjectTemplateSummary {
  id: string;
  /** Canonical manifest title. Used for import/project naming and telemetry. */
  title: string;
  /** Canonical manifest description. Used for import/project naming and telemetry. */
  description: string;
  /** Locale-derived UI title. Falls back directly to the canonical title. */
  displayTitle?: string;
  /** Locale-derived UI description. Falls back directly to the canonical description. */
  displayDescription?: string;
  i18n?: ProjectTemplateI18n;
  imageUrl: string;
  imageUrlDark: string;
  /** Preview URL (live site embed). Not a download. */
  templateUrl: string;
  /** Zip archive download URL on CDN. */
  zipUrl: string;
  /** Optional sha256 of the zip; reserved for future integrity check. */
  zipSha256?: string;
  version?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface ProjectTemplateListResponse {
  items: ProjectTemplateSummary[];
  total: number;
}
