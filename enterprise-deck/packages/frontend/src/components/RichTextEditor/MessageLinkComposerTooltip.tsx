import { useLingui } from '@lingui/react';
import { Tooltip } from '@verdent/design/v2';
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { createPortal } from 'react-dom';

import { isMac } from '../../utils/platform';
import type { EditorController } from './EditorController';
import { getMessageLinkOpenShortcutHint } from './MessageLinkExtension';

interface HoveredMessageLink {
  element: HTMLElement;
  href: string;
}

interface MessageLinkComposerTooltipProps {
  controller: EditorController;
}

function findMessageLink(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element
    ? target.closest<HTMLElement>(
        '.message-link[data-message-url], .message-link-icon[data-message-url]',
      )
    : null;
}

function getMessageLinkAnchorRect(element: HTMLElement): DOMRect {
  const nextElement = element.nextElementSibling;
  const textElement =
    element.classList.contains('message-link-icon') &&
    nextElement instanceof HTMLElement &&
    nextElement.matches('.message-link[data-message-url]') &&
    nextElement.dataset.messageUrl === element.dataset.messageUrl
      ? nextElement
      : element;

  // A wrapped inline link's bounding box starts at the leftmost continuation line.
  // Anchor to its first line instead, including when hovering the leading icon.
  return textElement.getClientRects()[0] ?? textElement.getBoundingClientRect();
}

function bindMessageLinkTooltipEvents(
  controller: EditorController,
  setHoveredLink: Dispatch<SetStateAction<HoveredMessageLink | null>>,
  setRect: Dispatch<SetStateAction<DOMRect | null>>,
): () => void {
  const editor = controller.editor;
  const editorView = editor.view;
  const editorElement = editorView.dom;
  let activeLink: HoveredMessageLink | null = null;
  let lastPointer: { x: number; y: number } | null = null;
  const dismiss = () => {
    activeLink = null;
    setHoveredLink(null);
    setRect(null);
  };
  const handleMouseMove = (event: MouseEvent) => {
    // DOM replacement can synthesize hover events without pointer movement.
    if (lastPointer?.x === event.clientX && lastPointer.y === event.clientY) return;
    lastPointer = { x: event.clientX, y: event.clientY };
    if (editorView.composing) return;

    const link = findMessageLink(event.target);
    const href = link?.dataset.messageUrl;
    if (!link || !href || !editorElement.contains(link)) {
      dismiss();
      return;
    }
    if (activeLink?.element === link && activeLink.href === href) return;

    activeLink = { element: link, href };
    setHoveredLink(activeLink);
    setRect(getMessageLinkAnchorRect(link));
  };
  const handleMouseOut = (event: MouseEvent) => {
    if (
      activeLink &&
      event.relatedTarget instanceof Node &&
      activeLink.element.contains(event.relatedTarget)
    ) {
      return;
    }
    dismiss();
  };

  editorElement.addEventListener('mousemove', handleMouseMove);
  editorElement.addEventListener('mouseout', handleMouseOut);
  editorElement.addEventListener('beforeinput', dismiss);
  editorElement.addEventListener('compositionstart', dismiss);
  editorElement.addEventListener('pointerdown', dismiss);
  editor.on('update', dismiss);
  return () => {
    editorElement.removeEventListener('mousemove', handleMouseMove);
    editorElement.removeEventListener('mouseout', handleMouseOut);
    editorElement.removeEventListener('beforeinput', dismiss);
    editorElement.removeEventListener('compositionstart', dismiss);
    editorElement.removeEventListener('pointerdown', dismiss);
    editor.off('update', dismiss);
  };
}

export function MessageLinkComposerTooltip({
  controller,
}: MessageLinkComposerTooltipProps) {
  const [hoveredLink, setHoveredLink] = useState<HoveredMessageLink | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  useLingui();
  const openHint = getMessageLinkOpenShortcutHint(isMac());

  useEffect(() => {
    const { editor } = controller;
    let unbindEvents: (() => void) | undefined;
    const unbind = () => {
      unbindEvents?.();
      unbindEvents = undefined;
    };
    const bind = () => {
      unbind();
      if (editor.isDestroyed) return;
      unbindEvents = bindMessageLinkTooltipEvents(controller, setHoveredLink, setRect);
    };

    editor.on('mount', bind);
    editor.on('unmount', unbind);
    bind();
    return () => {
      editor.off('mount', bind);
      editor.off('unmount', unbind);
      unbind();
    };
  }, [controller]);

  useEffect(() => {
    if (!hoveredLink) {
      setRect(null);
      return;
    }

    const updateRect = () => {
      if (!hoveredLink.element.isConnected) {
        setHoveredLink(null);
        return;
      }
      setRect(getMessageLinkAnchorRect(hoveredLink.element));
    };

    window.addEventListener('resize', updateRect);
    document.addEventListener('scroll', updateRect, true);
    return () => {
      window.removeEventListener('resize', updateRect);
      document.removeEventListener('scroll', updateRect, true);
    };
  }, [hoveredLink]);

  if (!hoveredLink || !rect) return null;

  // Keep the fixed anchor in viewport coordinates, outside transformed editor ancestors.
  return createPortal(
    <Tooltip
      isOpen
      placement='top-start'
      delay={0}
      closeDelay={0}
      classNames={{ base: 'pointer-events-none', content: 'max-w-[320px]' }}
      triggerClassName='pointer-events-none fixed'
      triggerStyle={{
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      }}
      content={
        <span className='flex min-w-0 flex-col gap-0.5'>
          <span className='whitespace-nowrap text-black-clear-85-v2'>
            {openHint}
          </span>
          <span className='break-all text-black-clear-45-v2'>
            {hoveredLink.href}
          </span>
        </span>
      }
    >
      <span aria-hidden='true' />
    </Tooltip>,
    hoveredLink.element.ownerDocument.body,
  );
}
