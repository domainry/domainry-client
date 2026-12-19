import type { ReleaseChannel } from './buildInfo.js';

export interface ProductCapabilities {
  enterpriseLoginRequired: boolean;
  managerArchive: boolean;
  hostedProductServices: boolean;
  hostedIntegrationService: boolean;
  hostedWebTools: boolean;
  remotePluginMarketplace: boolean;
  remoteSkillCatalog: boolean;
  publicAutoUpdate: boolean;
  remoteTelemetry: boolean;
  remoteErrorReporting: boolean;
}

export type ProductCapabilityOverrides = Partial<ProductCapabilities>;

const PUBLIC_CAPABILITIES: ProductCapabilities = Object.freeze({
  enterpriseLoginRequired: false,
  managerArchive: true,
  hostedProductServices: true,
  hostedIntegrationService: true,
  hostedWebTools: true,
  remotePluginMarketplace: true,
  remoteSkillCatalog: true,
  publicAutoUpdate: true,
  remoteTelemetry: true,
  remoteErrorReporting: true,
});

const ENTERPRISE_CAPABILITIES: ProductCapabilities = Object.freeze({
  enterpriseLoginRequired: true,
  managerArchive: false,
  hostedProductServices: false,
  hostedIntegrationService: false,
  hostedWebTools: false,
  remotePluginMarketplace: false,
  remoteSkillCatalog: false,
  publicAutoUpdate: false,
  remoteTelemetry: false,
  remoteErrorReporting: false,
});

export function resolveProductCapabilities(
  channel: ReleaseChannel,
  overrides: ProductCapabilityOverrides = {},
): ProductCapabilities {
  const defaults = channel === 'enterprise' ? ENTERPRISE_CAPABILITIES : PUBLIC_CAPABILITIES;
  return Object.freeze({ ...defaults, ...overrides });
}
