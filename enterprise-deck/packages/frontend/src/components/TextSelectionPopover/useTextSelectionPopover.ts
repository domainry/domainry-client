import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/react-dom';
import { debounce, throttle } from 'lodash-es';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { appController } from '../../models/AppController';
import { isInSelectableContainer } from './utils';

export interface UseTextSelectionPopoverReturn {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  floatingStyles: React.CSSProperties;
  selectedText: string;
  popoverRef: (node: HTMLDivElement | null) => void;
  selectedTextRef: React.RefObject<string>;
  handleAddToChat: () => void;
}

export function useTextSelectionPopover(
  onAddToChat: (text: string, opts: { fromReplyPanel: boolean }) => void,
): UseTextSelectionPopoverReturn {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedText, setSelectedText] = useState('');
  const selectedTextRef = useRef('');
  const fromReplyPanelRef = useRef(false);
  const floatingRef = useRef<HTMLDivElement | null>(null);
  const rangeRef = useRef<Range | null>(null);
  const closePopoverRef = useRef<() => void>(() => {});

  selectedTextRef.current = selectedText;

  const getVirtualElement = useCallback(() => {
    return {
      getBoundingClientRect: () => {
        if (rangeRef.current) {
          try {
            const rect = rangeRef.current.getBoundingClientRect();

            if (rect.width > 0 && rect.height > 0) {
              return rect;
            }

            closePopoverRef.current();
          } catch {
            closePopoverRef.current();
          }
        }
        return new DOMRect();
      },
    };
  }, []);

  const { floatingStyles, refs, update } = useFloating({
    strategy: 'fixed',
    placement: 'top-start',
    middleware: [offset(4), flip(), shift({ padding: 4 })],
  });

  useEffect(() => {
    if (isOpen && rangeRef.current) {
      refs.setReference(getVirtualElement());

      const cleanup = autoUpdate(getVirtualElement(), floatingRef.current!, update, {
        ancestorScroll: true,
        ancestorResize: true,
        elementResize: false,
        layoutShift: false,
      });

      return cleanup;
    }
  }, [isOpen, refs, getVirtualElement, update]);

  useEffect(() => {
    if (!isOpen) return;

    const handleScroll = throttle(() => {
      refs.setReference(getVirtualElement());
      update();
    }, 50);

    document.addEventListener('scroll', handleScroll, { passive: true, capture: true });

    return () => {
      document.removeEventListener('scroll', handleScroll, { capture: true });
      handleScroll.cancel();
    };
  }, [isOpen, refs, getVirtualElement, update]);

  const closePopover = useCallback(() => {
    setIsOpen(false);
    rangeRef.current = null;
  }, []);

  closePopoverRef.current = closePopover;

  const checkSelection = useCallback(() => {
    const selection = window.getSelection();

    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      return;
    }

    const text = selection.toString().trim();

    if (!text) {
      return;
    }

    const range = selection.getRangeAt(0);
    const anchorNode = selection.anchorNode;
    const focusNode = selection.focusNode;

    const inContainer = isInSelectableContainer(anchorNode) || isInSelectableContainer(focusNode);

    if (!inContainer) {
      return;
    }

    // Detect whether the selection originated from inside a reply (topic)
    // panel so the consumer can route Add-to-Chat into the topic composer.
    const findReplyAncestor = (node: Node | null): boolean => {
      let cur: Node | null = node;
      while (cur) {
        if (cur instanceof Element && cur.closest('[data-reply-panel="true"]')) {
          return true;
        }
        cur = cur.parentNode;
      }
      return false;
    };
    fromReplyPanelRef.current = findReplyAncestor(anchorNode) || findReplyAncestor(focusNode);

    const rect = range.getBoundingClientRect();

    if (rect.width === 0 && rect.height === 0) {
      return;
    }

    rangeRef.current = range.cloneRange();
    setSelectedText(text);
    setIsOpen(true);
  }, []);

  const handleAddToChat = useCallback(() => {
    if (selectedTextRef.current.trim()) {
      onAddToChat(selectedTextRef.current, { fromReplyPanel: fromReplyPanelRef.current });
      closePopover();
      window.getSelection()?.removeAllRanges();
    }
  }, [onAddToChat, closePopover]);

  const debouncedCheckSelection = useMemo(() => debounce(checkSelection, 200), [checkSelection]);

  useEffect(() => {
    const onSelectionChange = () => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        if (isOpen) {
          closePopover();
        }
        return;
      }
    };

    const onMouseUp = () => {
      debouncedCheckSelection();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (floatingRef.current && !floatingRef.current.contains(e.target as Node)) {
        closePopover();
      }
    };

    document.addEventListener('selectionchange', onSelectionChange);
    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('mousedown', onMouseDown);

    return () => {
      debouncedCheckSelection.cancel();
      document.removeEventListener('selectionchange', onSelectionChange);
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [debouncedCheckSelection, isOpen, closePopover]);

  useEffect(() => {
    if (isOpen && selectedText.trim()) {
      appController.shortcut.addContext('hasTextSelection');
    } else {
      appController.shortcut.removeContext('hasTextSelection');
    }
    return () => {
      appController.shortcut.removeContext('hasTextSelection');
    };
  }, [isOpen, selectedText]);

  useEffect(() => {
    return appController.shortcut.listenCommand('workbench.selection.addToChat', handleAddToChat);
  }, [handleAddToChat]);

  const setFloatingRef = useCallback(
    (node: HTMLDivElement | null) => {
      floatingRef.current = node;
      refs.setFloating(node);
    },
    [refs],
  );

  return {
    isOpen,
    setIsOpen: (open: boolean) => {
      if (!open) {
        closePopover();
      } else {
        setIsOpen(open);
      }
    },
    floatingStyles,
    selectedText,
    popoverRef: setFloatingRef,
    selectedTextRef,
    handleAddToChat,
  };
}
