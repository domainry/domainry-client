import { describe, it, expect } from 'vitest';
import { getGitErrorCode, isGitIdentityError } from '../gitErrors.js';

describe('getGitErrorCode', () => {
  it('detects NoUserNameConfigured from "author identity unknown"', () => {
    expect(getGitErrorCode({ message: 'author identity unknown' })).toBe('NoUserNameConfigured');
  });

  it('detects NoUserNameConfigured from "please tell me who you are"', () => {
    expect(getGitErrorCode({ message: 'Please tell me who you are' })).toBe('NoUserNameConfigured');
  });

  it('detects NoUserEmailConfigured', () => {
    expect(getGitErrorCode({ stderr: 'git config user.email' })).toBe('NoUserEmailConfigured');
  });

  it('detects RepositoryIsLocked', () => {
    expect(getGitErrorCode({ message: 'Another git process seems to be running' })).toBe(
      'RepositoryIsLocked',
    );
  });

  it('detects NotAGitRepository', () => {
    expect(getGitErrorCode({ stderr: 'fatal: not a git repository' })).toBe('NotAGitRepository');
  });

  it('detects DirtyWorkTree', () => {
    expect(getGitErrorCode({ message: 'Please, commit your changes or stash them' })).toBe(
      'DirtyWorkTree',
    );
  });

  it('detects Conflict', () => {
    expect(getGitErrorCode({ message: 'CONFLICT (content): Merge conflict in file.txt' })).toBe(
      'Conflict',
    );
  });

  it('detects AuthenticationFailed', () => {
    expect(getGitErrorCode({ stderr: 'Authentication failed for ...' })).toBe(
      'AuthenticationFailed',
    );
  });

  it('detects PushRejected', () => {
    expect(getGitErrorCode({ stderr: 'failed to push some refs' })).toBe('PushRejected');
  });

  it('detects BranchAlreadyExists', () => {
    expect(getGitErrorCode({ message: "a branch named 'main' already exists" })).toBe(
      'BranchAlreadyExists',
    );
  });

  it('detects InvalidBranchName', () => {
    expect(getGitErrorCode({ message: "'foo bar' is not a valid branch name" })).toBe(
      'InvalidBranchName',
    );
  });

  it('returns undefined for unknown errors', () => {
    expect(getGitErrorCode({ message: 'something else went wrong' })).toBeUndefined();
  });

  it('handles string errors', () => {
    expect(getGitErrorCode('not a git repository')).toBe('NotAGitRepository');
  });

  it('handles null/undefined', () => {
    expect(getGitErrorCode(null)).toBeUndefined();
    expect(getGitErrorCode(undefined)).toBeUndefined();
  });

  it('combines message and stderr for detection', () => {
    expect(getGitErrorCode({ message: 'error', stderr: 'repository not found' })).toBe(
      'RepositoryNotFound',
    );
  });
});

describe('isGitIdentityError', () => {
  it('returns true for user name errors', () => {
    expect(isGitIdentityError({ message: 'author identity unknown' })).toBe(true);
  });

  it('returns true for user email errors', () => {
    expect(isGitIdentityError({ stderr: 'git config user.email' })).toBe(true);
  });

  it('returns false for other errors', () => {
    expect(isGitIdentityError({ message: 'not a git repository' })).toBe(false);
  });
});
