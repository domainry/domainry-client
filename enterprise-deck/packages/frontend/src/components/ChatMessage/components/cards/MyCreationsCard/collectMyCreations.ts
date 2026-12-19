import type { ProjectSourceKind } from '@/models/projectSource';
import {
  extractOpenInBrowserPreview,
  getVisiblePreviewText,
} from '@/services/editor/projectPreviewTarget';
import type { ChatTurnData } from '@verdent/shared';
import { collectSuccessfulArtifactFilePaths } from '@verdent/shared/functions';

import type { CreationItem } from './parseCreationPaths';
import {
  getCreationCategory,
  isAllowedFeedBrowserPreviewUrl,
  isUrlCreationItem,
  parseFeedCreationPathsFromVisibleText,
} from './parseCreationPaths';

type WorkingTreeMessage = {
  type?: string;
  textType?: string;
  text?: string;
  toolName?: string;
  displayName?: string;
  toolStatus?: string;
  toolInput?: unknown;
  toolResult?: unknown;
};
export function isWebsiteCreation(item: CreationItem): boolean {
  return item.category === 'Websites';
}

function getCreationKey(item: CreationItem): string {
  if (isUrlCreationItem(item)) return `url:${item.url}`;
  return `file:${item.path}`;
}

function dedupeCreations(items: CreationItem[]): CreationItem[] {
  const seen = new Set<string>();
  return items.filter(item => {
    const key = getCreationKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function collectMyCreations(
  messages: readonly WorkingTreeMessage[],
  projectSource: ProjectSourceKind = 'local',
): CreationItem[] {
  return collectMyCreationsFromWorkingTree(messages, projectSource);
}

function collectLastOpenInBrowserCreation(
  messages: readonly WorkingTreeMessage[],
  projectSource: ProjectSourceKind,
): CreationItem | null {
  for (let index = messages.length - 1; index >= 0; index--) {
    const preview = extractOpenInBrowserPreview([messages[index]], projectSource);
    if (!preview || !isAllowedFeedBrowserPreviewUrl(preview.url)) continue;
    return {
      type: 'url',
      ...preview,
      category: 'Websites',
    };
  }
  return null;
}

export function collectMyCreationsFromWorkingTree(
  messages: readonly WorkingTreeMessage[],
  projectSource: ProjectSourceKind = 'local',
  workspacePath?: string,
): CreationItem[] {
  const browserItem = collectLastOpenInBrowserCreation(messages, projectSource);
  if (browserItem) return [browserItem];

  const toolItems: CreationItem[] = collectSuccessfulArtifactFilePaths(messages, workspacePath)
    .filter(path => getCreationCategory(path) === 'Websites')
    .map(path => ({ path, category: 'Websites' }));
  const visibleText = getVisiblePreviewText(messages);
  const visibleTextItems = parseFeedCreationPathsFromVisibleText(visibleText);
  return dedupeCreations([...toolItems, ...visibleTextItems]);
}

type TurnCreationCollector = (turn: ChatTurnData) => CreationItem[];

export function collectVisibleMyCreationsForTurn(
  turn: ChatTurnData,
  projectSource: ProjectSourceKind,
  collector?: TurnCreationCollector,
  workspacePath?: string,
): CreationItem[] {
  if (turn.wip) return [];
  return collector
    ? collector(turn)
    : collectMyCreationsFromWorkingTree(
        turn.agentWorkingTree.messages,
        projectSource,
        workspacePath,
      );
}

/**
 * Resolves the latest completed turn that produced a website creation. This is
 * intentionally independent from the last message because later turns may
 * contain only prose or non-website artifacts.
 */
export function resolveLatestWebsiteCreationTurnIndex(
  turns: readonly ChatTurnData[],
  projectSource: ProjectSourceKind,
  collector?: TurnCreationCollector,
  workspacePath?: string,
): number | null {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const creations = collectVisibleMyCreationsForTurn(
      turns[index],
      projectSource,
      collector,
      workspacePath,
    );
    if (creations.some(isWebsiteCreation)) return index;
  }
  return null;
}
