import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { EditorController } from '../EditorController';

function getDisplayLabelPlaceholder(controller: EditorController) {
  const { doc } = controller.editor.state;
  if (doc.childCount !== 1) return '';

  const paragraph = doc.child(0);
  if (paragraph.type.name !== 'paragraph' || paragraph.childCount !== 2) return '';

  const displayLabel = paragraph.child(0);
  const spacer = paragraph.child(1);
  if (
    displayLabel.type.name !== 'displayLabel' ||
    !spacer.isText ||
    spacer.text !== ' '
  ) {
    return '';
  }

  const placeholder = displayLabel.attrs.placeholder;
  return typeof placeholder === 'string' ? placeholder : '';
}

export function useDisplayLabelPlaceholder(
  controller: EditorController,
  attachedCount: number,
) {
  const placeholderRef = useRef<HTMLDivElement>(null);
  const [placeholder, setPlaceholder] = useState(() =>
    getDisplayLabelPlaceholder(controller),
  );

  useEffect(() => {
    const { editor } = controller;
    const updatePlaceholder = () => {
      setPlaceholder(getDisplayLabelPlaceholder(controller));
    };

    updatePlaceholder();
    editor.on('transaction', updatePlaceholder);
    return () => {
      editor.off('transaction', updatePlaceholder);
    };
  }, [controller]);

  const visible = attachedCount === 0 && placeholder.length > 0;

  useLayoutEffect(() => {
    if (!visible) return;

    const placeholderElement = placeholderRef.current;
    const editor = controller.editor.view.dom;
    const displayLabel = editor.querySelector<HTMLElement>('[data-display-label]');
    if (!placeholderElement || !displayLabel) return;

    const updateIndent = () => {
      const editorRect = editor.getBoundingClientRect();
      const displayLabelRect = displayLabel.getBoundingClientRect();
      let cursorRight = displayLabelRect.right;

      const spacer = displayLabel.nextSibling;
      if (spacer?.nodeType === Node.TEXT_NODE && spacer.textContent === ' ') {
        const range = document.createRange();
        range.selectNodeContents(spacer);
        const spacerRect = range.getBoundingClientRect();
        if (spacerRect.width > 0) cursorRight = spacerRect.right;
      }

      placeholderElement.style.setProperty(
        '--display-label-placeholder-indent',
        `${Math.max(0, cursorRight - editorRect.left + 4)}px`,
      );
    };

    updateIndent();
    if (typeof ResizeObserver === 'undefined') return;

    const resizeObserver = new ResizeObserver(updateIndent);
    resizeObserver.observe(editor);
    resizeObserver.observe(displayLabel);
    return () => resizeObserver.disconnect();
  }, [controller, placeholder, visible]);

  return { placeholder, placeholderRef, visible };
}
