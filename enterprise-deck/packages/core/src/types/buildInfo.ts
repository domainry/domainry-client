export type ReleaseChannel = 'dev' | 'alpha' | 'beta' | 'enterprise' | 'public';

export interface BuildInfo {
  version: string;
  buildDate: string;
  channel: ReleaseChannel;
  commit: string;
  branch: string;
  buildNumber: string;
}
