export interface GitHubRepo {
  id: number | string;
  name: string;
  full_name: string;
  private?: boolean;
  language?: string | null;
  clone_url?: string;
  html_url?: string;
  default_branch?: string;
  owner?: {
    login?: string;
    avatar_url?: string;
  };
}
