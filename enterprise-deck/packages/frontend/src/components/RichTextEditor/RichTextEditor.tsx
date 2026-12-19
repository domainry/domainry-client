import { useLingui } from '@lingui/react';
import { EditorContent } from '@tiptap/react';
import { observer } from 'mobx-react-lite';
import { useEffect, useLayoutEffect } from 'react';

import { useDisplayLabelPlaceholder } from './DisplayLabel/useDisplayLabelPlaceholder';
import { EditorController } from './EditorController';
import { ImageAttachmentView } from './ImageAttachment/ImageAttachmentView';
import { MessageLinkComposerTooltip } from './MessageLinkComposerTooltip';
import './editor.css';

export interface RichTextEditorProps {
  controller: EditorController;
  onFocus?: () => void;
  onBlur?: () => void;
  testId?: string;
}

export const RichTextEditor = observer(({ controller, onFocus, onBlur, testId }: RichTextEditorProps) => {
  const { i18n } = useLingui();

  // Force editor to re-render placeholder when language changes
  useEffect(() => {
    // Dispatch an empty transaction to trigger placeholder update
    const { editor } = controller;
    if (editor && !editor.isDestroyed) {
      editor.view.dispatch(editor.view.state.tr);
    }
  }, [controller, i18n.locale]);

  // Also re-evaluate the placeholder when the image attachment count changes,
  // so the hint disappears as soon as an image is added (and reappears when
  // the last one is removed). Tiptap's Placeholder only re-runs on editor
  // transactions, but adding an image does not produce one.
  const attachedCount = controller.imageAttachmentController.attachedImages.length;
  const {
    placeholder: displayLabelPlaceholder,
    placeholderRef: displayLabelPlaceholderRef,
    visible: showDisplayLabelPlaceholder,
  } = useDisplayLabelPlaceholder(controller, attachedCount);
  useEffect(() => {
    const { editor } = controller;
    if (editor && !editor.isDestroyed) {
      editor.view.dispatch(editor.view.state.tr);
    }
  }, [controller, attachedCount]);

  // EditorContent owns a wrapper, whereas Playwright must target the actual
  // contenteditable ProseMirror node to type with `fill()`.
  useLayoutEffect(() => {
    const editor = controller.editor;
    if (!editor || editor.isDestroyed) return;

    const editable = editor.view.dom;
    if (!testId) {
      editable.removeAttribute('data-testid');
      return;
    }

    editable.setAttribute('data-testid', testId);
    return () => editable.removeAttribute('data-testid');
  }, [controller.editor, testId]);

  return (
    <>
      <ImageAttachmentView controller={controller.imageAttachmentController} />
      <div className='rich-text-editor-content message-link-composer'>
        <EditorContent
          editor={controller.editor}
          onFocus={onFocus}
          onBlur={onBlur}
        />
        {showDisplayLabelPlaceholder && (
          <div
            ref={displayLabelPlaceholderRef}
            className='display-label-placeholder-overlay'
            aria-hidden='true'
          >
            {displayLabelPlaceholder}
          </div>
        )}
        <MessageLinkComposerTooltip controller={controller} />
      </div>
    </>
  );
});
