import type { IWorkbookData } from '@univerjs/core';
import type { KnowledgeCitationAnchor } from '@verdent/core/services/Application/KnowledgeAgentToolPort';
import { renderAsync } from 'docx-preview';
import { useEffect, useRef, useState } from 'react';
import { decodeXlsx } from '../services/editor/xlsxCodec';
import { KnowledgeCitationWorkbookView } from './KnowledgeCitationWorkbookView';

interface OfficePreviewProps {
  buffer: ArrayBuffer;
  anchor?: KnowledgeCitationAnchor;
  matchContent?: string;
  onReady(): void;
  onFailure(): void;
}

const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/gu, '').toLowerCase();

export function KnowledgeCitationWordPreview({ buffer, anchor, matchContent, onReady, onFailure }: OfficePreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let active = true;
    const body = document.createElement('div');
    void renderAsync(buffer, body, undefined, {
      className: 'citation-docx', inWrapper: true, ignoreWidth: true, ignoreHeight: true,
      breakPages: false, useBase64URL: true, renderAltChunks: false,
    }).then(() => {
      if (!active) return;
      for (const link of Array.from(body.querySelectorAll('a'))) {
        const href = link.getAttribute('href') ?? '';
        if (!href.startsWith('#')) link.removeAttribute('href');
      }
      container.replaceChildren(body);
      if (anchor?.para_index !== undefined) {
        // Builder paragraph indices enumerate Mammoth content blocks, not
        // Word pages or rendered DOM paragraphs. Match authorized source text.
        const content = normalize(matchContent ?? '');
        const paragraphs = Array.from(body.querySelectorAll<HTMLElement>('article p'));
        const candidates = paragraphs.map(element => ({ element, text: normalize(element.textContent ?? '') }))
          .filter(item => item.text.length > 0 && content.includes(item.text))
          .sort((a, b) => b.text.length - a.text.length);
        const best = candidates[0];
        if (!best || candidates.filter(item => item.text === best.text).length !== 1) {
          throw new Error('Original Word block could not be located unambiguously');
        }
        best.element.style.outline = '2px solid #8ab4ff';
        best.element.style.outlineOffset = '4px';
        container.scrollTop = best.element.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop - 32;
      }
      onReady();
    }).catch(() => { if (active) onFailure(); });
    return () => { active = false; container.replaceChildren(); };
  }, [buffer, anchor?.para_index, matchContent, onReady, onFailure]);
  return <div ref={containerRef} className='size-full overflow-auto text-black' />;
}

export function KnowledgeCitationSpreadsheetPreview({ buffer, anchor, onReady, onFailure }: OfficePreviewProps) {
  const [snapshot, setSnapshot] = useState<IWorkbookData>();
  useEffect(() => {
    let active = true;
    void decodeXlsx(buffer).then(result => { if (active) setSnapshot(result.snapshot); })
      .catch(() => { if (active) onFailure(); });
    return () => { active = false; };
  }, [buffer, onFailure]);
  if (!snapshot) return null;
  return <KnowledgeCitationWorkbookView key={snapshot.id} snapshot={snapshot} anchor={anchor} onReady={onReady} onFailure={onFailure} />;
}
