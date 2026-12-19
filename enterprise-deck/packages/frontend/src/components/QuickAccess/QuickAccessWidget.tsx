import { observer } from 'mobx-react-lite';
import path from 'path-browserify';
import type { IQuickPickItem } from '../../services/QuickAccess/types';
import { FileIcon } from '../FileIcon';
import { LeftEllipsis } from '../LeftEllipsis';
import { SelectorItem } from '../Selector';
import { SearchSelector } from '../Selector/SearchSelector';
import { getFilenameHighlights, renderHighlightedText } from '../renderHighlightText';

interface QuickAccessWidgetProps {
  visible: boolean;
  items: IQuickPickItem[];
  query: string;
  loading: boolean;
  placeholder: string;
  onQueryChange: (query: string) => void;
  onSelect: (item: IQuickPickItem) => void;
  onClose: () => void;
}

export const QuickAccessWidget = observer((props: QuickAccessWidgetProps) => {
  const { visible, items, query, loading, placeholder, onQueryChange, onSelect, onClose } = props;

  if (!visible) return null;

  const handleQuery = (q: string) => {
    onQueryChange(q);
  };

  const renderItem = (item: IQuickPickItem, active: boolean) => {
    const resource = item.resource;
    if (!resource) return null;
    const filename = path.basename(resource);
    const dirname = path.dirname(resource);
    const filenameHighlights = getFilenameHighlights(false, resource, filename, item.highlights);
    return (
      <SelectorItem active={active} selected={false} disabled={false}>
        <div className='flex items-center gap-2 text-[13px] overflow-hidden'>
          <FileIcon className='flex-none' path={filename} isDirectory={false} />
          <div className='flex-grow-0 flex-shrink font-[600] text-clear-800'>
            {renderHighlightedText(filename, filenameHighlights, 'text-[#3CB88C]')}
          </div>
          {dirname && dirname !== '.' && (
            <LeftEllipsis tooltip={false} className='text-clear-500'>
              {renderHighlightedText(dirname, item.highlights)}
            </LeftEllipsis>
          )}
        </div>
      </SelectorItem>
    );
  };

  const renderHeader = () => {
    return (
      <div className='px-[6px]'>
        <span className='text-[12px] text-black-clear-45-v2'>Files</span>
      </div>
    );
  };

  return (
    <div className='fixed inset-0 z-50 flex justify-center items-start pt-[43px]'>
      <div className='absolute inset-0' onClick={onClose} />
      <div className='relative w-[600px]'>
        <SearchSelector
          items={items}
          query={query}
          onQuery={handleQuery}
          isSearching={loading}
          searchPlaceholder={placeholder}
          renderItem={renderItem}
          onSelect={onSelect}
          onClose={onClose}
          emptyMessage={query ? 'No results found' : ''}
          classNames={{
            container: 'max-h-[400px]',
            searchWrapper: 'pt-[8px]',
            inputWrapper: 'text-[13px]',
            contentWrapper: 'px-[6px] pb-2',
          }}
          itemWrapperClassName=''
          loadingDelay={300}
        />
      </div>
    </div>
  );
});
