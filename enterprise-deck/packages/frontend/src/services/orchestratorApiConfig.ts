let configStage: string | undefined;

export function setConfigEnv(stage: string | undefined): void {
  configStage = stage;
}

export type ConfigEnv = 'dev' | 'fenji' | 'online';

export function resolveConfigEnv(): ConfigEnv | undefined {
  const stage = configStage;
  return stage === 'prod' ? 'online' : stage === 'dev' || stage === 'fenji' ? stage : undefined;
}

export function resolveWebsiteOrigin(): string {
  return 'https://www.verdent.ai';
}

export function buildWebsiteOutboundUrl(url: string): string {
  const target = new URL(url);
  target.searchParams.set('app_source', 'deck');
  target.searchParams.set('ots', 'deck');
  return target.toString();
}
