import { useLingui } from '@lingui/react';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import { EarthIcon, SearchIcon } from '@verdent/design/icons';
import React, { useMemo } from 'react';
import { t } from '@lingui/core/macro';
import { type ExpandableListItem, ExpandableListTool } from '../../common';
import type { ToolPropsForName } from '../../hooks/helpers';

interface SearchResultDoc {
  title: string;
  url: string;
  summary?: string;
}

interface SearchResultItem {
  doc: SearchResultDoc[];
  query: string;
}

const WebSearchTool: React.FC<ToolPropsForName<'web_search'>> = React.memo(({ tool }) => {
  useLingui();
  const searchTerm = tool.toolInput?.search_term || '';
  const toolStatus = tool.toolStatus;

  const parsedResults = useMemo((): SearchResultDoc[] | null => {
    if (!tool.toolResult) return null;
    try {
      const parsed = JSON.parse(tool.toolResult) as SearchResultItem[];
      if (!Array.isArray(parsed) || parsed.length === 0) return null;

      const firstItem = parsed[0];
      if (!firstItem.doc || !Array.isArray(firstItem.doc)) return null;

      return firstItem.doc.filter(d => d.title && d.url);
    } catch {
      return null;
    }
  }, [tool.toolResult]);

  const list: ExpandableListItem[] = useMemo(() => {
    if (!parsedResults) return [];
    return parsedResults.map(doc => ({
      icon: <EarthIcon size={14} />,
      title: doc.title,
      tooltip: doc.url,
      onClick: () => {
        openUrlInPreview({ url: doc.url, title: doc.title });
      },
    }));
  }, [parsedResults]);

  const renderLabel = (status: typeof toolStatus) => {
    if (status === 'streaming') {
      return searchTerm ? t`Searching for "${searchTerm}"` : t`Searching`;
    }
    if (status === 'calling') {
      return t`Searching for "${searchTerm}"`;
    }
    if (status === 'error') {
      return t`Search failed`;
    }
    return t`Searched for "${searchTerm}"`;
  };

  return (
    <ExpandableListTool
      toolStatus={toolStatus}
      defaultIcon={<SearchIcon />}
      renderLabel={renderLabel}
      list={list}
    />
  );
});

export default WebSearchTool;
