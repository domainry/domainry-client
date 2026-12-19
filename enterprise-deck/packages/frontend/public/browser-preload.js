/**
 * Browser Preload Script - Element Selector Toolbar
 * Inspired by Stagewise, injects a floating toolbar into webview pages
 * that allows selecting DOM elements and extracting context.
 *
 * Communicates with the host BrowserEditorPane via Electron IPC.
 */

const { ipcRenderer } = require('electron');

(function () {
  'use strict';

  let isSelecting = false;
  let hoveredElement = null;
  let selectedElement = null;
  let toolbar = null;
  let overlay = null;
  let highlightBox = null;

  // ─── Styles ───
  const TOOLBAR_STYLES = `
    position: fixed;
    bottom: 16px;
    right: 16px;
    z-index: 2147483647;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    background: rgba(24, 24, 27, 0.92);
    backdrop-filter: blur(8px);
    border-radius: 10px;
    box-shadow: 0 4px 24px rgba(0,0,0,0.25);
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 12px;
    color: #e4e4e7;
    cursor: default;
    user-select: none;
    transition: opacity 0.2s;
  `;

  const HIGHLIGHT_STYLES = `
    position: fixed;
    pointer-events: none;
    z-index: 2147483646;
    border: 2px solid #6366f1;
    background: rgba(99, 102, 241, 0.08);
    border-radius: 2px;
    transition: all 0.1s ease;
  `;

  const BTN_STYLES = `
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 5px 10px;
    border: none;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.15s;
    white-space: nowrap;
  `;

  // ─── Utility: extract context from element ───
  function extractElementContext(el) {
    if (!el) return null;

    const rect = el.getBoundingClientRect();
    const computedStyle = window.getComputedStyle(el);

    // Build CSS selector path
    const selectorPath = buildSelectorPath(el);

    // Get relevant computed styles
    const relevantStyles = {};
    const styleProps = [
      'display', 'position', 'width', 'height', 'margin', 'padding',
      'color', 'backgroundColor', 'fontSize', 'fontFamily', 'fontWeight',
      'border', 'borderRadius', 'flexDirection', 'justifyContent', 'alignItems',
      'gap', 'overflow', 'opacity', 'zIndex', 'boxShadow',
    ];
    for (const prop of styleProps) {
      const val = computedStyle.getPropertyValue(
        prop.replace(/([A-Z])/g, '-$1').toLowerCase()
      );
      if (val && val !== 'none' && val !== 'normal' && val !== 'auto' && val !== '0px') {
        relevantStyles[prop] = val;
      }
    }

    // Get outer HTML (truncated)
    let html = el.outerHTML;
    if (html.length > 2000) {
      html = html.substring(0, 2000) + '... (truncated)';
    }

    // Get text content (truncated)
    let textContent = el.textContent?.trim() || '';
    if (textContent.length > 500) {
      textContent = textContent.substring(0, 500) + '...';
    }

    return {
      tagName: el.tagName.toLowerCase(),
      id: el.id || undefined,
      className: el.className || undefined,
      selector: selectorPath,
      textContent,
      html,
      styles: relevantStyles,
      rect: {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      },
      attributes: getRelevantAttributes(el),
    };
  }

  function buildSelectorPath(el) {
    const parts = [];
    let current = el;
    while (current && current !== document.body && parts.length < 5) {
      let selector = current.tagName.toLowerCase();
      if (current.id) {
        selector += `#${current.id}`;
        parts.unshift(selector);
        break;
      }
      if (current.className && typeof current.className === 'string') {
        const classes = current.className.trim().split(/\s+/).slice(0, 2).join('.');
        if (classes) selector += `.${classes}`;
      }
      parts.unshift(selector);
      current = current.parentElement;
    }
    return parts.join(' > ');
  }

  function getRelevantAttributes(el) {
    const attrs = {};
    const skip = new Set(['class', 'id', 'style']);
    for (const attr of el.attributes) {
      if (!skip.has(attr.name) && attr.value) {
        attrs[attr.name] = attr.value.length > 200
          ? attr.value.substring(0, 200) + '...'
          : attr.value;
      }
    }
    return Object.keys(attrs).length > 0 ? attrs : undefined;
  }

  // ─── Highlight ───
  function showHighlight(el) {
    if (!highlightBox) return;
    const rect = el.getBoundingClientRect();
    highlightBox.style.display = 'block';
    highlightBox.style.left = rect.left + 'px';
    highlightBox.style.top = rect.top + 'px';
    highlightBox.style.width = rect.width + 'px';
    highlightBox.style.height = rect.height + 'px';
  }

  function hideHighlight() {
    if (highlightBox) highlightBox.style.display = 'none';
  }

  // ─── Event Handlers ───
  function onMouseMove(e) {
    if (!isSelecting) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && el !== toolbar && !toolbar?.contains(el) && el !== highlightBox) {
      hoveredElement = el;
      showHighlight(el);
    }
  }

  function onMouseClick(e) {
    if (!isSelecting) return;
    if (toolbar?.contains(e.target)) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    if (hoveredElement) {
      selectedElement = hoveredElement;
      const context = extractElementContext(selectedElement);
      if (context) {
        ipcRenderer.sendToHost('stagewise-context', context);
        // Flash the highlight green briefly
        if (highlightBox) {
          highlightBox.style.borderColor = '#22c55e';
          highlightBox.style.background = 'rgba(34, 197, 94, 0.12)';
          setTimeout(() => {
            highlightBox.style.borderColor = '#6366f1';
            highlightBox.style.background = 'rgba(99, 102, 241, 0.08)';
          }, 400);
        }
      }
      stopSelecting();
    }
  }

  function startSelecting() {
    isSelecting = true;
    document.body.style.cursor = 'crosshair';
    highlightBox.style.display = 'none';
    updateToolbarUI();
  }

  function stopSelecting() {
    isSelecting = false;
    hoveredElement = null;
    document.body.style.cursor = '';
    hideHighlight();
    updateToolbarUI();
  }

  // ─── Toolbar UI ───
  function updateToolbarUI() {
    if (!toolbar) return;
    const btn = toolbar.querySelector('#sw-select-btn');
    if (!btn) return;
    if (isSelecting) {
      btn.textContent = '✕ Cancel';
      btn.style.background = '#ef4444';
      btn.style.color = '#fff';
    } else {
      btn.textContent = '⊙ Select Element';
      btn.style.background = '#6366f1';
      btn.style.color = '#fff';
    }
  }

  function createToolbar() {
    // Highlight box
    highlightBox = document.createElement('div');
    highlightBox.setAttribute('style', HIGHLIGHT_STYLES);
    highlightBox.style.display = 'none';
    document.documentElement.appendChild(highlightBox);

    // Toolbar
    toolbar = document.createElement('div');
    toolbar.setAttribute('style', TOOLBAR_STYLES);
    toolbar.innerHTML = `
      <span style="font-size:13px;margin-right:2px;">⚡</span>
      <span style="opacity:0.7;font-size:11px;">Verdent</span>
      <button id="sw-select-btn" style="${BTN_STYLES} background:#6366f1;color:#fff;">⊙ Select Element</button>
    `;
    document.documentElement.appendChild(toolbar);

    // Button handler
    const btn = toolbar.querySelector('#sw-select-btn');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isSelecting) {
        stopSelecting();
      } else {
        startSelecting();
      }
    });

    // Global listeners
    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('click', onMouseClick, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isSelecting) {
        stopSelecting();
      }
    }, true);
  }

  // ─── Init ───
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createToolbar);
  } else {
    createToolbar();
  }
})();
