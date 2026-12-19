/**
 * EditorToolbarContext - Context for editor-specific toolbar actions
 *
 * Allows editor components to dynamically register toolbar buttons
 * without coupling to parent components.
 */

import type { ReactNode } from 'react';
import { createContext } from 'react';

export interface ToolbarAction {
  /** Unique identifier for this action */
  id: string;

  /** Function to render the toolbar button(s) */
  render: () => ReactNode;

  /** Priority for ordering (lower number = higher priority, default: 100) */
  priority?: number;
}

export interface EditorToolbarContextType {
  /** Register a new toolbar action */
  registerAction: (action: ToolbarAction) => void;

  /** Unregister a toolbar action by ID */
  unregisterAction: (id: string) => void;
}

export const EditorToolbarContext = createContext<EditorToolbarContextType | null>(null);
