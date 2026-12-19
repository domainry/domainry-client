// ============================================================================
// Git Error Detection Utilities
// Based on VS Code's Git extension error handling patterns
// See: https://github.com/microsoft/vscode/blob/main/extensions/git/src/git.ts
// ============================================================================

/**
 * Git error codes for identifying specific error conditions.
 * Modeled after VS Code's GitErrorCodes enum.
 */
export type GitErrorCode =
  // Identity & Configuration
  | 'NoUserNameConfigured'
  | 'NoUserEmailConfigured'
  // Repository State
  | 'NotAGitRepository'
  | 'RepositoryIsLocked'
  | 'RepositoryNotFound'
  // Working Tree
  | 'DirtyWorkTree'
  | 'UnmergedChanges'
  | 'Conflict'
  // Remote Operations
  | 'AuthenticationFailed'
  | 'PermissionDenied'
  | 'RemoteConnectionError'
  | 'CantAccessRemote'
  // Push/Pull
  | 'PushRejected'
  | 'NoUpstreamBranch'
  // Branch Operations
  | 'BranchNotFullyMerged'
  | 'BranchAlreadyExists'
  | 'InvalidBranchName';

/**
 * Extract error text from various error object shapes.
 * Handles different error formats from Git commands, IPC, and other sources.
 */
function getErrorText(error: any): string {
  if (!error) return '';

  const parts: string[] = [];

  if (typeof error === 'string') {
    parts.push(error);
  } else {
    if (error.message) parts.push(error.message);
    if (error.errorMessage) parts.push(error.errorMessage);
    if (error.stderr) parts.push(error.stderr);
    if (error.stdout) parts.push(error.stdout);
    if (error.raw) parts.push(error.raw);
  }

  return parts.join(' ');
}

/**
 * Detect Git error code from error object.
 * Returns undefined if error doesn't match any known pattern.
 *
 * Usage:
 *   const code = getGitErrorCode(error);
 *   if (code === 'NoUserNameConfigured' || code === 'NoUserEmailConfigured') {
 *     // Handle identity error
 *   }
 */
export function getGitErrorCode(error: any): GitErrorCode | undefined {
  const text = getErrorText(error);

  // Identity errors - user.name or user.email not configured
  if (
    /author identity unknown/i.test(text) ||
    /committer identity unknown/i.test(text) ||
    /please tell me who you are/i.test(text) ||
    /git config.*user\.name/i.test(text) ||
    /\*\*\*.*user\.name/i.test(text)
  ) {
    return 'NoUserNameConfigured';
  }
  if (/git config.*user\.email/i.test(text) || /\*\*\*.*user\.email/i.test(text)) {
    return 'NoUserEmailConfigured';
  }

  // Repository state errors
  if (/another git process seems to be running/i.test(text)) {
    return 'RepositoryIsLocked';
  }
  if (/not a git repository/i.test(text)) {
    return 'NotAGitRepository';
  }
  if (/repository not found/i.test(text)) {
    return 'RepositoryNotFound';
  }

  // Working tree errors
  if (/please,? commit your changes or stash them/i.test(text)) {
    return 'DirtyWorkTree';
  }
  if (/not possible because you have unmerged files/i.test(text)) {
    return 'UnmergedChanges';
  }
  if (/\bCONFLICT\b/.test(text)) {
    return 'Conflict';
  }

  // Authentication errors
  if (/authentication failed/i.test(text)) {
    return 'AuthenticationFailed';
  }
  if (/permission.*denied/i.test(text)) {
    return 'PermissionDenied';
  }
  if (/could not read from remote repository/i.test(text)) {
    return 'RemoteConnectionError';
  }
  if (/unable to access/i.test(text)) {
    return 'CantAccessRemote';
  }

  // Push/Pull errors
  if (/failed to push some refs/i.test(text)) {
    return 'PushRejected';
  }
  if (/has no upstream branch/i.test(text)) {
    return 'NoUpstreamBranch';
  }

  // Branch errors
  if (/branch '.+' is not fully merged/i.test(text)) {
    return 'BranchNotFullyMerged';
  }
  if (/a branch named '.+' already exists/i.test(text)) {
    return 'BranchAlreadyExists';
  }
  if (/is not a valid branch name/i.test(text)) {
    return 'InvalidBranchName';
  }

  return undefined;
}

/**
 * Check if an error is a Git identity configuration error.
 * Convenience wrapper around getGitErrorCode for the most common check.
 */
export function isGitIdentityError(error: any): boolean {
  const code = getGitErrorCode(error);
  return code === 'NoUserNameConfigured' || code === 'NoUserEmailConfigured';
}
