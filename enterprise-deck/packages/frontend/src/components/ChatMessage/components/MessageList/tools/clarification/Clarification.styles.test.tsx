import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClarificationAnswerItem } from './ClarificationAnswerItem';
import { ClarificationTextarea } from './ClarificationTextarea';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('Clarification styles', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    i18n.loadAndActivate({ locale: 'en', messages: {} });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('uses 14px typography for options and free-form answers', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ClarificationAnswerItem
            checked={false}
            value='Option'
            onChange={vi.fn()}
            onCheckedChange={vi.fn()}
            type='radio'
            disabled
          />
          <ClarificationTextarea value='' onChange={vi.fn()} />
        </I18nProvider>,
      );
    });

    const option = Array.from(container.querySelectorAll('span')).find(
      element => element.textContent === 'Option',
    );
    const textarea = container.querySelector('textarea');
    const optionRow = option?.parentElement?.parentElement;
    const optionRowStyle = optionRow ? window.getComputedStyle(optionRow) : null;
    const revealWrapper = optionRow?.parentElement?.parentElement;
    const revealWrapperStyle = revealWrapper ? window.getComputedStyle(revealWrapper) : null;

    expect(option && window.getComputedStyle(option).fontSize).toBe('14px');
    expect(optionRowStyle?.minHeight).toBe('28px');
    expect(optionRowStyle?.width).toBe('100%');
    expect(optionRowStyle?.borderRadius).toBe('8px');
    expect(revealWrapperStyle?.width).toBe('calc(100% + 8px)');
    expect(revealWrapperStyle?.marginLeft).toBe('-4px');
    expect(revealWrapperStyle?.marginRight).toBe('-4px');
    expect(textarea?.className).toContain('!text-[14px]');
    expect(textarea?.className).toContain('!leading-5');
  });

  it('renders radio and checkbox selection icons at 16px', () => {
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ClarificationAnswerItem
            checked
            value='Radio option'
            onChange={vi.fn()}
            onCheckedChange={vi.fn()}
            type='radio'
            disabled
          />
          <ClarificationAnswerItem
            checked
            value='Checkbox option'
            onChange={vi.fn()}
            onCheckedChange={vi.fn()}
            type='checkbox'
            disabled
          />
        </I18nProvider>,
      );
    });

    const selectionIcons = container.querySelectorAll('svg[width="16"][height="16"]');

    expect(selectionIcons).toHaveLength(2);
    for (const icon of selectionIcons) {
      expect(icon.getAttribute('width')).toBe('16');
      expect(icon.getAttribute('height')).toBe('16');
    }
  });

  it('does not enter editing or change selection while an option is disabled', () => {
    const onChange = vi.fn();
    const onCheckedChange = vi.fn();
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ClarificationAnswerItem
            checked={false}
            value='Streaming option'
            onChange={onChange}
            onCheckedChange={onCheckedChange}
            type='radio'
            disabled
          />
        </I18nProvider>,
      );
    });

    const option = Array.from(container.querySelectorAll('span')).find(
      element => element.textContent === 'Streaming option',
    );
    const optionRow = option?.parentElement?.parentElement;
    act(() => {
      optionRow?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      optionRow?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });

    expect(container.querySelector('input')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it('keeps the edit button slot mounted before and during hover interactions', () => {
    const renderOption = (disabled: boolean) => {
      act(() => {
        root.render(
          <I18nProvider i18n={i18n}>
            <ClarificationAnswerItem
              checked={false}
              value='A long option that must keep the same wrapping width'
              onChange={vi.fn()}
              onCheckedChange={vi.fn()}
              type='radio'
              disabled={disabled}
            />
          </I18nProvider>,
        );
      });
    };

    renderOption(true);
    const reservedEditButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Edit"]',
    );
    expect(reservedEditButton).not.toBeNull();
    expect(reservedEditButton?.disabled).toBe(true);
    expect(reservedEditButton?.className).toContain('size-5');

    renderOption(false);
    expect(container.querySelector('button[aria-label="Edit"]')).toBe(reservedEditButton);
    expect(reservedEditButton?.disabled).toBe(false);
  });
});
