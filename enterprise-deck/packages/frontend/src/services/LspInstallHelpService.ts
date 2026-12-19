/**
 * LspInstallHelpService - Manages LSP installation error notifications
 *
 * When LSP installation or startup fails, this service shows a persistent
 * toast notification with a link to the LSP settings page.
 */

import { makeAutoObservable } from 'mobx';
import { toastController } from '../components/Toast';
import { appController } from '../models/AppController';

export interface LspInstallErrorData {
  projectId: number;
  language: string;
  languageName: string;
  errorMessage: string;
}

class LspInstallHelpService {
  private _disposers: Array<() => void> = [];

  constructor() {
    makeAutoObservable(this);
  }

  init(): void {
    if (this._disposers.length > 0) {
      return;
    }

    // LSP error toast disabled per product decision: keep backend logging,
    // but do not surface install/startup errors to the user via toast.
  }

  dispose(): void {
    for (const disposer of this._disposers) {
      disposer();
    }
    this._disposers = [];
  }

  /**
   * Show a persistent toast notification for LSP errors
   * User can click to open LSP settings page
   */
  private showErrorToast(data: LspInstallErrorData): void {
    const isNetworkError = data.errorMessage.toLowerCase().includes('network disconnect');

    if (isNetworkError) {
      toastController.error({
        title: 'Network disconnected',
        description: `${data.languageName} LSP installation was interrupted. Please check your network connection and try again.`,
        timeout: 0,
        linkText: 'Open Settings',
        onClick: () => {
          appController.openSettings({
            target: 'lsp',
            search: data.language,
          });
        },
      });
    } else {
      toastController.error({
        title: `${data.languageName} LSP Error`,
        description: data.errorMessage,
        timeout: 0,
        linkText: 'Open Settings',
        onClick: () => {
          appController.openSettings({
            target: 'lsp',
            search: data.language,
          });
        },
      });
    }
  }

  // DEV ONLY: Mock error toast for testing UI
  showMockError(
    scenario:
      | 'npm-missing'
      | 'install-failed'
      | 'startup-error'
      | 'permission-denied'
      | 'network-error',
  ): void {
    const scenarios: Record<typeof scenario, LspInstallErrorData> = {
      'npm-missing': {
        projectId: 1,
        language: 'typescript',
        languageName: 'TypeScript',
        errorMessage: 'Failed to install typescript-language-server: npm command not found',
      },
      'install-failed': {
        projectId: 1,
        language: 'python',
        languageName: 'Python',
        errorMessage:
          'npm ERR! code ENOENT\nnpm ERR! spawn git ENOENT\nPlease check your git and npm installation.',
      },
      'startup-error': {
        projectId: 1,
        language: 'rust',
        languageName: 'Rust',
        errorMessage: 'rust-analyzer failed to start: command not found',
      },
      'permission-denied': {
        projectId: 1,
        language: 'go',
        languageName: 'Go',
        errorMessage: "EACCES: permission denied, mkdir '/usr/local/lib/lsp-servers/gopls'",
      },
      'network-error': {
        projectId: 1,
        language: 'vue',
        languageName: 'Vue',
        errorMessage: 'Failed to download: connect ETIMEDOUT. Check your network connection.',
      },
    };

    this.showErrorToast(scenarios[scenario]);
  }
}

export const lspInstallHelpService = new LspInstallHelpService();

// DEV ONLY: Expose to window for testing
if (typeof window !== 'undefined') {
  (
    window as unknown as { __lspInstallHelpService: typeof lspInstallHelpService }
  ).__lspInstallHelpService = lspInstallHelpService;
}
