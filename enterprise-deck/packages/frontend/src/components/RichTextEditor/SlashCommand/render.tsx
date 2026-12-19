import { ReactRenderer } from '@tiptap/react';

import { SuggestionKeyDownProps, SuggestionProps } from '@tiptap/suggestion';
import { SelectorRef } from '../../Selector';
import { SlashCommandPopover } from './SlashCommandPopover';

class SlashRenderer {
  renderer: ReactRenderer<SelectorRef> | null = null;

  constructor(
    private readonly getProjectCommandsDir: () => string,
    private readonly getProjectId?: () => number | undefined,
    private readonly getManagerMode?: () => boolean,
    private readonly getCliAgent?: () => string | undefined,
  ) {}

  onStart = (props: SuggestionProps) => {
    if (!props.clientRect) return;
    this.renderer = new ReactRenderer(SlashCommandPopover, {
      props: {
        ...props,
        onClose: this.onExit,
        getProjectCommandsDir: this.getProjectCommandsDir,
        getProjectId: this.getProjectId,
        getManagerMode: this.getManagerMode,
        getCliAgent: this.getCliAgent,
      },
      editor: props.editor,
    });
    document.body.appendChild(this.renderer.element);
  };

  onUpdate = (props: SuggestionProps) => {
    if (!this.renderer) return;
    this.renderer.updateProps({
      ...props,
      onClose: this.onExit,
      getProjectCommandsDir: this.getProjectCommandsDir,
      getProjectId: this.getProjectId,
      getManagerMode: this.getManagerMode,
      getCliAgent: this.getCliAgent,
    });
  };

  onKeyDown = (props: SuggestionKeyDownProps) => {
    if (!this.renderer) return false;
    return this.renderer.ref?.onKeyDown(props) || false;
  };

  onExit = () => {
    if (!this.renderer) return;
    this.renderer.element.remove();
    this.renderer.destroy();
    this.renderer = null;
  };
}

export function renderSlashCommands(options: {
  getProjectCommandsDir: () => string;
  getProjectId?: () => number | undefined;
  getManagerMode?: () => boolean;
  getCliAgent?: () => string | undefined;
}) {
  return () =>
    new SlashRenderer(options.getProjectCommandsDir, options.getProjectId, options.getManagerMode, options.getCliAgent);
}
