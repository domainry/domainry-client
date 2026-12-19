import { observer } from 'mobx-react-lite';
import { appController } from '../../models/AppController';
import { useAddToChat } from '../AddToChat';
import { TextSelectionPopoverUI } from './TextSelectionPopoverUI';
import { useTextSelectionPopover } from './useTextSelectionPopover';

export const TextSelectionPopover = observer(
  ({ hideCreateNewTask = false }: { hideCreateNewTask?: boolean }) => {
  const addToChatService = useAddToChat();
  const project = appController.activeProject;

  const { isOpen, setIsOpen, floatingStyles, selectedText, popoverRef, handleAddToChat } =
    useTextSelectionPopover((text, { fromReplyPanel }) => {
      // Only route into the topic composer when the selection actually came
      // from inside the reply panel; selections from the main message list
      // keep going to the main chatbox.
      if (fromReplyPanel && addToChatService.insertTextInReply(text)) return;
      addToChatService.insertText(text);
    });

  const handleAddToNewTask = () => {
    if (!selectedText.trim() || !project?.activeWorkspace) return;

    project.activeWorkspace.deselectSession();
    setTimeout(() => {
      addToChatService.insertText(selectedText);
    }, 200);
    setIsOpen(false);
    window.getSelection()?.removeAllRanges();
  };

  const handleCopy = () => {
    if (selectedText.trim()) {
      navigator.clipboard.writeText(selectedText);
    }
  };
  const handleClose = () => {
    setIsOpen(false);
    window.getSelection()?.removeAllRanges();
  };

  return (
    <TextSelectionPopoverUI
      isOpen={isOpen}
      floatingStyles={floatingStyles}
      popoverRef={popoverRef}
      shortcutText={appController.shortcut.format('workbench.selection.addToChat') ?? ''}
      onAddToChat={handleAddToChat}
      onAddToNewTask={handleAddToNewTask}
      onCopy={handleCopy}
      onClose={handleClose}
      hideCreateNewTask={hideCreateNewTask}
    />
  );
});
