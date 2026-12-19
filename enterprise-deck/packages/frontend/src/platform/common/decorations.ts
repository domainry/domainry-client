/**
 * Decoration provider interface
 * Allows providers to add visual decorations to files (Git status, errors, etc.)
 */

import type { Event } from './events';
import type { URI } from './uri';

// Decoration data structure
export interface IDecoration {
  /**
   * Weight determines the priority of decorations when multiple decorations
   * are applied to the same resource. Higher weight wins.
   */
  readonly weight?: number;

  /**
   * Color to apply to the file/folder (e.g., Git status colors)
   */
  readonly color?: string;

  /**
   * Letter to display as a badge (e.g., 'M' for modified, 'A' for added)
   */
  readonly letter?: string;

  /**
   * Tooltip text to display on hover
   */
  readonly tooltip?: string;

  /**
   * Badge text (e.g., 'S' for staged)
   */
  readonly badge?: string;

  /**
   * Optional strikethrough (e.g., for deleted files)
   */
  readonly strikethrough?: boolean;
}

// Decoration provider interface
export interface IDecorationProvider {
  /**
   * Provide decoration for a resource
   * @param uri The resource to decorate
   * @returns Decoration or undefined if no decoration
   */
  provideDecoration(uri: URI): IDecoration | undefined;

  /**
   * Event fired when decorations change
   */
  readonly onDidChangeDecorations: Event<URI[]>;
}

// Decoration service interface
export interface IDecorationService {
  /**
   * Register a decoration provider
   * @param id Unique identifier for this provider
   * @param provider The decoration provider
   */
  registerDecorationProvider(id: string, provider: IDecorationProvider): void;

  /**
   * Unregister a decoration provider
   * @param id The provider identifier
   */
  unregisterDecorationProvider(id: string): void;

  /**
   * Get decorations for a resource
   * @param uri The resource to get decorations for
   * @returns Array of decorations, sorted by weight (highest first)
   */
  getDecorations(uri: URI): IDecoration[];

  /**
   * Event fired when any decoration changes
   */
  readonly onDidChangeDecorations: Event<URI[]>;
}

// Git-specific decoration colors (common use case)
export const GitDecorationColors = {
  MODIFIED: 'var(--color-git-modified)',
  UNTRACKED: 'var(--color-git-untracked)',
  DELETED: 'var(--color-git-deleted)',
  CONFLICTED: 'var(--color-git-conflicted)',
  IGNORED: 'var(--color-git-ignored)',
  STAGED: 'var(--color-git-staged)',
  RENAMED: 'var(--color-git-renamed)',
  ADDED: 'var(--color-git-added)',
};

// Git-specific decoration letters
export const GitDecorationLetters = {
  MODIFIED: 'M',
  ADDED: 'A',
  DELETED: 'D',
  RENAMED: 'R',
  COPIED: 'C',
  UNTRACKED: 'U',
  CONFLICTED: '!',
  IGNORED: 'I',
};
