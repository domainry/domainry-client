import { SuggestionProps } from '@tiptap/suggestion';
import { CustomSlashCommand } from '@verdent/main/types';
import { useMemoizedFn } from 'ahooks';
import { observer } from 'mobx-react-lite';
import { forwardRef, useEffect, useRef, useState } from 'react';
import { ipcService } from '../../../services/IPCService';
import { SelectorRef } from '../../Selector';
import { SuggestionPopover } from '../shared/SuggestionPopover';
import { CommandList } from './CommandList';

export interface SlashCommandPopoverProps extends SuggestionProps<CustomSlashCommand> {
  onClose: () => void;
  getProjectCommandsDir: () => string;
  getProjectId?: () => number | undefined;
  getManagerMode?: () => boolean;
  getCliAgent?: () => string | undefined;
}

export const SlashCommandPopover = observer(
  forwardRef<SelectorRef, SlashCommandPopoverProps>((props, ref) => {
    const { onClose, getProjectCommandsDir, getProjectId, getManagerMode, getCliAgent, ...suggestionProps } =
      props;
    const { query, command, clientRect } = suggestionProps;
    const cliAgent = getCliAgent?.();
    const [isLoading, setIsLoading] = useState(false);
    const [commands, setCommands] = useState<CustomSlashCommand[]>([]);

    const handleSelect = (item: CustomSlashCommand) => {
      command(item);
    };

    const requestId = useRef(0);
    const handleQuery = useMemoizedFn(async (query: string) => {
      const id = ++requestId.current;
      try {
        setIsLoading(true);
        const result = await ipcService.slashCommands.loadCustomCommands({
          projectId: getProjectId?.(),
          projectPath: getProjectCommandsDir(),
          query,
          managerMode: getManagerMode?.() ?? false,
          cliAgent,
        });
        if (id !== requestId.current) return;
        setCommands(result.commands);
        setIsLoading(false);
      } catch (error) {
        if (id !== requestId.current) return;
        setCommands([]);
        console.error('[SlashCommandPopover] Failed to load custom commands:', error);
        setIsLoading(false);
      }
    });

    useEffect(() => {
      handleQuery(query);
    }, [query, cliAgent, handleQuery]);

    return (
      <SuggestionPopover onClose={onClose} clientRect={clientRect}>
        <CommandList ref={ref} onSelect={handleSelect} items={commands} isLoading={isLoading} />
      </SuggestionPopover>
    );
  }),
);
