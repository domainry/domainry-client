/**
 * Tree data structure for react-arborist
 * This type is specific to the tree library and should not leak into service layer
 */

import type { ExplorerItem } from '../../models/fileExplorer/explorerItem';

export type TreeData = {
  id: string;
  name: string;
  item: ExplorerItem;
  children?: TreeData[];
};
