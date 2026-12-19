import { z } from 'zod';

// --- Zod Schemas ---

const pluginNameRegex = /^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/;
const optionalUrlOrEmptySchema = z.preprocess(value => {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
}, z.string().url().optional());

export const pluginManifestSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(128)
    .regex(pluginNameRegex, 'Must be lowercase kebab-case, start/end with alphanumeric'),
  version: z.string().optional(),
  description: z.string().optional(),
  author: z
    .object({
      name: z.string(),
      email: z.string().email().optional(),
    })
    .optional(),
  homepage: z.string().url().optional(),
  repository: optionalUrlOrEmptySchema,
  license: z.string().optional(),
  keywords: z.array(z.string()).optional(),
  logo: z.string().optional(),
  darkLogo: z.string().optional(),
  skills: z.union([z.string(), z.array(z.string())]).optional(),
  rules: z.union([z.string(), z.array(z.string())]).optional(),
  subagents: z.union([z.string(), z.array(z.string())]).optional(),
  commands: z.union([z.string(), z.array(z.string())]).optional(),
  apps: z
    .union([
      z.string(),
      z.record(
        z.string(),
        z
          .object({
            id: z.string().min(1).optional(),
          })
          .passthrough(),
      ),
    ])
    .optional(),
});

// --- TypeScript Types ---

export type PluginManifest = z.infer<typeof pluginManifestSchema>;

export interface MCPOAuthConfig {
  clientId?: string;
  clientSecret?: string;
}

export interface MCPServerConfig {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  transportType?: 'stdio' | 'http' | 'sse';
  headers?: Record<string, string>;
  enabled?: boolean;
  oauth?: MCPOAuthConfig;
  scopes?: string[];
  verdentScope?: {
    projectPaths?: string[];
    sessionIds?: string[];
  };
}

export interface DiscoveredSkill {
  name: string;
  description: string;
  dirPath: string;
  filePath: string;
}

export interface DiscoveredRule {
  name: string;
  description: string;
  prompt: string;
  filePath: string;
}

export interface DiscoveredSubagent {
  name: string;
  description: string;
  content: string;
  color: string;
  model?: string;
  filePath: string;
}

export interface DiscoveredCommand {
  name: string;
  description: string;
  content: string;
  filePath: string;
}

export interface DiscoveredHostApp {
  name: string;
  id: string;
  filePath: string;
}

export interface DiscoveredPlugin {
  manifest: PluginManifest;
  rootPath: string;
  skills: DiscoveredSkill[];
  rules: DiscoveredRule[];
  subagents: DiscoveredSubagent[];
  commands: DiscoveredCommand[];
  apps: DiscoveredHostApp[];
}

export type PluginSource = 'builtin' | 'local' | 'marketplace';
export type PluginScope = 'user';

export interface PluginComponentCounts {
  skills: number;
  rules: number;
  subagents: number;
  commands: number;
}

export interface MarketplacePluginDetailSectionItem {
  name: string;
  desc?: string;
  filePath?: string;
}

export interface MarketplacePluginDetailSection {
  name: string;
  list: MarketplacePluginDetailSectionItem[];
}

export interface MarketplacePluginPolicy {
  installation: 'AVAILABLE' | 'PRIVATE' | 'DISABLED' | 'UNAVAILABLE';
  authentication?: 'NONE' | 'ON_INSTALL' | 'ON_DEMAND';
}

export interface MarketplacePluginManifestEntry {
  name: string;
  version: string;
  zipUrl: string;
  zipSha256: string;
  revision: string;
  description?: string;
  displayName: string;
  shortDescription?: string;
  longDescription?: string;
  developerName?: string;
  category?: string;
  capabilities: string[];
  defaultPrompt?: string[];
  brandColor?: string | null;
  logo?: string | null;
  darkLogo?: string | null;
  composerIcon?: string | null;
  composerIconDark?: string | null;
  screenshots: string[];
  homepage?: string;
  repository?: string;
  license?: string;
  policy: MarketplacePluginPolicy;
  details: MarketplacePluginDetailSection[];
  source: PluginSource;
}

export interface MarketplaceManifest {
  generatedAt?: string;
  plugins: MarketplacePluginManifestEntry[];
}

export interface PluginRuntimeBindings {
  activatedAt?: string;
  /** @deprecated kept for migration from v1 bindings */
  skillIds?: string[];
  /** @deprecated kept for migration from v1 bindings */
  ruleIds?: string[];
  /** @deprecated kept for migration from v1 bindings */
  subagentIds?: string[];
  /** @deprecated kept for migration from v1 bindings */
  commandNames?: string[];
}

export interface InstalledPluginRecord {
  scope: PluginScope;
  installPath: string;
  revision: string;
  zipSha256?: string;
  manifestVersion?: string;
  installedAt: string;
  lastUpdated: string;
  runtimeBindings?: PluginRuntimeBindings;
}

export interface InstalledPluginsState {
  version: 2;
  plugins: Record<string, InstalledPluginRecord[]>;
}

export interface InstalledPluginView {
  installKey: string;
  pluginId: string;
  sourceId: string;
  scope: PluginScope;
  installPath: string;
  revision: string;
  zipSha256?: string;
  manifestVersion?: string;
  installedAt: string;
  lastUpdated: string;
  runtimeBindings?: PluginRuntimeBindings;
}

export interface MarketplacePluginListItem extends MarketplacePluginManifestEntry {
  installKey: string;
  installed: boolean;
  isInstalled: boolean;
  installedAt?: string;
  lastUpdated?: string;
  hasUpdate: boolean;
  cachePath: string;
  components: PluginComponentCounts;
}

export interface MarketplacePluginDetailData {
  plugin: MarketplacePluginManifestEntry;
  installKey: string;
  cachePath: string;
  installed?: InstalledPluginView;
  isInstalled: boolean;
  hasUpdate: boolean;
  runtime: DiscoveredPlugin | null;
  components: PluginComponentCounts;
}

export interface PluginEnvRequirement {
  key: string;
  description?: string;
}

export interface PluginInstallInfo {
  pluginId: string;
  installKey: string;
  revision: string;
  manifestVersion?: string;
  components: PluginComponentCounts;
  requiredEnvVars: PluginEnvRequirement[];
  tokenUrl?: string;
  alreadyCached: boolean;
}
