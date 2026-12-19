/**
 * LSP related types shared between main and frontend
 */

/** Status of a language's LSP server */
export type LanguageLspStatus = 'ready' | 'loading' | 'not_installed' | 'error';

/** Information about a single language's LSP configuration */
export interface LanguageLspInfo {
  /** Language identifier (e.g. "typescript", "python") */
  language: string;
  /** Human-readable language name (e.g. "TypeScript / JavaScript") */
  languageName: string;
  /** Current status of the LSP server */
  status: LanguageLspStatus;
  /** Command used to start the LSP server */
  command: string;
  /** File extensions handled by this language */
  fileExtensions: string[];
  /** Whether using default or custom config */
  configSource: 'default' | 'custom';
  /** Error message if status is 'error' */
  errorMessage?: string;
}

/** Project-level LSP information */
export interface ProjectLspInfo {
  /** Languages detected in this project with their LSP status */
  detectedLanguages: LanguageLspInfo[];
  /** Whether the project has a custom .verdent/lsp.json config */
  hasCustomConfig: boolean;
  /** Path where LSP servers are installed */
  lspServerPath: string;
}

/** All supported languages with their default configurations */
export interface DefaultLspLanguage {
  language: string;
  languageName: string;
  command: string;
  fileExtensions: string[];
}

/** Global LSP status for a single language */
export interface GlobalLspLanguageStatus {
  language: string;
  languageName: string;
  command: string;
  fileExtensions: string[];
  /** Whether the LSP server binary is installed */
  installed: boolean;
  /** Whether auto-install is enabled for this language */
  autoInstall: boolean;
  /** Path to the binary if installed */
  binaryPath?: string;
  /** Install command for manual installation */
  installCommand?: string;
  /** Last error message if server failed to start or crashed */
  lastError?: string;
  /** Timestamp when the last error occurred */
  lastErrorTime?: number;
  /** Whether installation is currently in progress */
  installing?: boolean;
}

/** Global LSP configuration info */
export interface GlobalLspInfo {
  /** Bundled language service without system binaries or external config files. */
  embedded?: boolean;
  /** All supported languages with their status */
  languages: GlobalLspLanguageStatus[];
  /** Path where LSP servers are installed */
  lspServerPath: string;
  /** Path to global config file (display path) */
  configPath: string;
  /** Path to LSP log file (display path) */
  logPath: string;
}
