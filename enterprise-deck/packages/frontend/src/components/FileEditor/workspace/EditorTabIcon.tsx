/**
 * EditorTabIcon - Determines the appropriate icon for an editor tab
 */

import { FileIcon } from '@/components/FileIcon';
import { DiffIcon, DocumentIcon, RobotIcon } from '@verdent/design/icons';
import { Globe } from 'lucide-react';
import type { EditorInput } from '../../../services/editor';
import {
  ChangesEditorInput,
  DiffEditorInput,
  PlanEditorInput,
  SubagentEditorInput,
} from '../../../services/editor';
import { BrowserEditorInput } from '../../../services/editor/BrowserEditorInput';

export interface EditorTabIconProps {
  input: EditorInput;
  filePath: string;
  size?: number;
  className?: string;
}

export function EditorTabIcon({
  input,
  filePath,
  size = 12,
  className = 'flex-shrink-0',
}: EditorTabIconProps) {
  if (input instanceof PlanEditorInput) {
    return <DocumentIcon size={size} className={className} />;
  }

  if (input instanceof SubagentEditorInput) {
    return <RobotIcon size={size} className={className} />;
  }

  if (input instanceof DiffEditorInput || input instanceof ChangesEditorInput) {
    return <DiffIcon size={size} className={className} />;
  }

  if (input instanceof BrowserEditorInput) {
    return <Globe size={size} className={className} />;
  }

  return <FileIcon path={filePath} isDirectory={false} size={size} className={className} />;
}
