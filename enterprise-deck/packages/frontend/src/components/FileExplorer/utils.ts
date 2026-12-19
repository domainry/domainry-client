import { t } from '@lingui/core/macro';
import { isSubPath, normalizePathForComparison } from '../../utils/filePath';
import { isWindows } from '../../utils/platform';
import type { FileTreeNode } from './types';

// Tree navigation utilities
export const findNodeInTree = (nodes: FileTreeNode[], targetPath: string): FileTreeNode | null => {
  for (const node of nodes) {
    if (node.path === targetPath) return node;
    if (node.children) {
      const found = findNodeInTree(node.children, targetPath);
      if (found) return found;
    }
  }
  return null;
};

// Get all visible nodes in order for keyboard navigation
export const getVisibleNodes = (
  nodes: FileTreeNode[],
  expandedPaths: Set<string>,
): FileTreeNode[] => {
  const visibleNodes: FileTreeNode[] = [];

  const traverse = (nodeList: FileTreeNode[]) => {
    for (const node of nodeList) {
      visibleNodes.push(node);
      if (node.type === 'directory' && expandedPaths.has(node.path) && node.children) {
        traverse(node.children);
      }
    }
  };

  traverse(nodes);
  return visibleNodes;
};

// Drag and drop utilities
export const findEffectiveDragTarget = (
  hoveredNode: FileTreeNode | null,
  expandedNodes: Set<string>,
  fileTree: FileTreeNode[],
): FileTreeNode | null => {
  if (!hoveredNode) return null;

  // If it's a directory, it's always a valid target
  if (hoveredNode.type === 'directory') {
    return hoveredNode;
  }

  // If it's a file, find the nearest expanded directory that contains it
  // First, try the immediate parent
  const pathParts = hoveredNode.path.split('/');

  // Check each parent directory level
  for (let i = pathParts.length - 1; i > 0; i--) {
    const parentPath = pathParts.slice(0, i).join('/');
    const parentNode = findNodeInTree(fileTree, parentPath);

    if (parentNode && parentNode.type === 'directory' && expandedNodes.has(parentPath)) {
      return parentNode;
    }
  }

  // If no expanded parent found, return null (will default to root)
  return null;
};

// Check if a node is within the expanded area of a target directory
export const isNodeInExpandedArea = (
  node: FileTreeNode,
  targetDir: FileTreeNode,
  expandedNodes: Set<string>,
): boolean => {
  if (!targetDir || targetDir.type !== 'directory') return false;

  // Root directory case - all nodes are always in root area
  if (targetDir.isRoot || targetDir.path === '') {
    return true;
  }

  // If the target directory is not expanded, only the directory itself should be highlighted
  if (!expandedNodes.has(targetDir.path)) {
    return node.path === targetDir.path;
  }

  // If the target directory is expanded, highlight it and all its children
  return node.path === targetDir.path || node.path.startsWith(`${targetDir.path}/`);
};

// Path utilities
export const normalizePath = (filePath: string): string => normalizePathForComparison(filePath);

export const isPathWithinProject = (absolutePath: string, projectPath: string): boolean => {
  return isSubPath(absolutePath, projectPath);
};

// Validation utilities
export const validateFileName = (name: string): string | null => {
  if (!name.trim()) {
    return t`Name cannot be empty`;
  }

  const invalidCharsRegex = /[<>:"/\\|?*]/g;
  const matches = name.match(invalidCharsRegex);
  if (matches) {
    const uniqueChars = Array.from(new Set(matches));
    if (uniqueChars.length === 1) {
      return t`Name contains invalid character: ${uniqueChars[0]}`;
    }
    return t`Name contains invalid characters: ${uniqueChars.join(' ')}`;
  }

  // 仅在 Windows 平台检查保留名称
  if (isWindows()) {
    const reservedNames = [
      'CON',
      'PRN',
      'AUX',
      'NUL',
      'COM1',
      'COM2',
      'COM3',
      'COM4',
      'COM5',
      'COM6',
      'COM7',
      'COM8',
      'COM9',
      'LPT1',
      'LPT2',
      'LPT3',
      'LPT4',
      'LPT5',
      'LPT6',
      'LPT7',
      'LPT8',
      'LPT9',
    ];
    if (reservedNames.includes(name.toUpperCase())) {
      return t`Cannot use system reserved names`;
    }
  }

  return null;
};
