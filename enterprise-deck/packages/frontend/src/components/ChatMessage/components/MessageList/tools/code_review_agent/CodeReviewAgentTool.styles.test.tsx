import { Checkbox } from '@verdent/design/v2';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import {
  CODE_REVIEW_CHECKBOX_SIZE,
  CODE_REVIEW_FIX_ACTION_GROUP_CLASS_NAME,
  CODE_REVIEW_FIX_BUTTON_CLASS_NAME,
  CODE_REVIEW_FIX_BUTTON_SIZE,
  CODE_REVIEW_FIX_DIVIDER_CLASS_NAME,
  CODE_REVIEW_FIX_MENU_BUTTON_CLASS_NAME,
  CODE_REVIEW_FIX_MORE_ICON_SIZE,
  FILE_LOCATION_BADGE_LINK_CLASS_NAME,
  FileLocationBadge,
  FooterSection,
  FooterStats,
  IssueCheckboxSlot,
  IssueDescription,
  IssueSeverityLabel,
  IssueTitleRow,
  LintCheckLine,
  ResultBody,
  ResultSection,
  SeverityBadge,
  StatusRow,
  StatusText,
  SummaryText,
  WorkingTreeContainer,
} from './CodeReviewAgentTool.styles';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const containers: HTMLDivElement[] = [];

function renderStyles() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);

  const root = createRoot(container);
  act(() => {
    root.render(
      <>
        <SummaryText data-testid='summary'>Summary</SummaryText>
        <StatusRow data-testid='status-row'>
          <StatusText>Work done</StatusText>
        </StatusRow>
        <WorkingTreeContainer
          data-testid='working-tree-container'
          $maxHeight={400}
        />
        <ResultSection data-testid='result-section' />
        <ResultSection
          data-testid='result-section-with-parent-scroll'
          $constrainHeight={false}
        />
        <ResultBody data-testid='result-body' />
        <ResultBody
          data-testid='result-body-without-scroll'
          $constrainHeight={false}
        />
        <FooterSection data-testid='footer-section' />
        <FooterStats data-testid='footer-stats'>:1</FooterStats>
        <IssueCheckboxSlot data-testid='issue-checkbox-slot' />
        <IssueTitleRow data-testid='issue-title-row' />
        <LintCheckLine data-testid='lint'>Lint Check</LintCheckLine>
        <SeverityBadge data-testid='badge' severity='P1'>
          P1
        </SeverityBadge>
        <IssueSeverityLabel data-testid='label' severity='P2'>
          P2
        </IssueSeverityLabel>
        <FileLocationBadge
          className={FILE_LOCATION_BADGE_LINK_CLASS_NAME}
          data-testid='file'
        >
          src/App.tsx
        </FileLocationBadge>
        <IssueDescription data-testid='description'>
          <code data-testid='code'>src/App.tsx</code>
          <a data-testid='link' href='/src/App.tsx'>
            src/App.tsx
          </a>
        </IssueDescription>
        <Checkbox className='review-checkbox' size={CODE_REVIEW_CHECKBOX_SIZE} />
      </>,
    );
  });

  return { container, root };
}

describe('CodeReviewAgentTool result typography', () => {
  afterEach(() => {
    for (const container of containers.splice(0)) {
      container.remove();
    }
  });

  it('uses 14px throughout the review result and blue for clickable file targets', () => {
    const { container, root } = renderStyles();

    for (const testId of [
      'summary',
      'lint',
      'badge',
      'label',
      'file',
      'description',
      'code',
      'footer-stats',
    ]) {
      const element = container.querySelector(`[data-testid="${testId}"]`);
      expect(element && window.getComputedStyle(element).fontSize).toBe('14px');
    }

    const file = container.querySelector('[data-testid="file"]');
    expect(file?.classList.contains('text-blue-500')).toBe(true);
    expect(file && window.getComputedStyle(file).backgroundColor).toBe(
      'rgba(0, 0, 0, 0)',
    );
    expect(
      container.querySelector('[data-testid="description"]')?.tagName,
    ).toBe('DIV');
    const footerStats = container.querySelector('[data-testid="footer-stats"]');
    expect(footerStats && window.getComputedStyle(footerStats).fontWeight).toBe('400');

    act(() => root.unmount());
  });

  it('uses the design-system size that maps review checkboxes to 16px', () => {
    const { container, root } = renderStyles();
    const checkboxIcon = container.querySelector(
      '.review-checkbox div[style*="width: 16px"]',
    );

    expect(CODE_REVIEW_CHECKBOX_SIZE).toBe('lg');
    expect(checkboxIcon).not.toBeNull();
    expect(checkboxIcon && window.getComputedStyle(checkboxIcon).height).toBe('16px');

    act(() => root.unmount());
  });

  it('uses 14px typography for the completed working-tree title', () => {
    const { container, root } = renderStyles();
    const statusRow = container.querySelector('[data-testid="status-row"]');

    expect(statusRow && window.getComputedStyle(statusRow).fontSize).toBe('14px');
    expect(statusRow && window.getComputedStyle(statusRow).lineHeight).toBe('22px');

    act(() => root.unmount());
  });

  it('reuses the 28px primary button specification for fix actions', () => {
    expect(CODE_REVIEW_FIX_BUTTON_SIZE).toBe(28);
    expect(CODE_REVIEW_FIX_ACTION_GROUP_CLASS_NAME).toContain('h-7');
    expect(CODE_REVIEW_FIX_ACTION_GROUP_CLASS_NAME).toContain('rounded-[8px]');
    expect(CODE_REVIEW_FIX_ACTION_GROUP_CLASS_NAME).toContain('bg-transparent');
    expect(CODE_REVIEW_FIX_ACTION_GROUP_CLASS_NAME).not.toContain(
      'bg-button-solid-main-v2',
    );
    expect(CODE_REVIEW_FIX_BUTTON_CLASS_NAME).toContain('!rounded-r-none');
    expect(CODE_REVIEW_FIX_MENU_BUTTON_CLASS_NAME).toContain('!w-7');
    expect(CODE_REVIEW_FIX_DIVIDER_CLASS_NAME).toContain('h-4');
    expect(CODE_REVIEW_FIX_DIVIDER_CLASS_NAME).toContain('w-[0.5px]');
    expect(CODE_REVIEW_FIX_MORE_ICON_SIZE).toBe(18);
  });

  it('aligns expanded review content with the review header inset', () => {
    const { container, root } = renderStyles();
    const statusRow = container.querySelector('[data-testid="status-row"]');
    const workingTree = container.querySelector(
      '[data-testid="working-tree-container"]',
    );
    const result = container.querySelector('[data-testid="result-section"]');
    const footer = container.querySelector('[data-testid="footer-section"]');

    for (const element of [statusRow, footer]) {
      expect(element && window.getComputedStyle(element).paddingLeft).toBe('16px');
      expect(element && window.getComputedStyle(element).paddingRight).toBe('16px');
    }
    expect(footer && window.getComputedStyle(footer).borderTopWidth).toBe('0.5px');
    for (const element of [workingTree, result]) {
      const styles = element && window.getComputedStyle(element);
      expect(styles && styles.marginLeft).toBe('12px');
      expect(styles && styles.marginRight).toBe('12px');
      expect(styles && styles.marginBottom).toBe('12px');
      expect(styles && styles.paddingLeft).toBe('12px');
      expect(styles && styles.borderRadius).toBe('8px');
    }
    expect(workingTree && window.getComputedStyle(workingTree).paddingRight).toBe('12px');
    expect(result && window.getComputedStyle(result).paddingRight).toBe('0px');
    expect(workingTree && window.getComputedStyle(workingTree).display).toBe('flex');
    expect(workingTree && window.getComputedStyle(workingTree).maxHeight).toBe('400px');

    act(() => root.unmount());
  });

  it('keeps the status row fixed while only the result body scrolls', () => {
    const { container, root } = renderStyles();
    const result = container.querySelector('[data-testid="result-section"]');
    const body = container.querySelector('[data-testid="result-body"]');
    const unconstrainedBody = container.querySelector(
      '[data-testid="result-body-without-scroll"]',
    );

    expect(result && window.getComputedStyle(result).maxHeight).toBe('400px');
    expect(result && window.getComputedStyle(result).overflow).toBe('hidden');
    expect(body && window.getComputedStyle(body).overflowY).toBe('auto');
    expect(body && window.getComputedStyle(body).paddingRight).toBe('12px');
    expect(unconstrainedBody && window.getComputedStyle(unconstrainedBody).overflowY).toBe(
      'visible',
    );

    act(() => root.unmount());
  });

  it('vertically centers issue checkboxes with the 22px title row', () => {
    const { container, root } = renderStyles();
    const checkboxSlot = container.querySelector(
      '[data-testid="issue-checkbox-slot"]',
    );
    const titleRow = container.querySelector('[data-testid="issue-title-row"]');

    expect(checkboxSlot && window.getComputedStyle(checkboxSlot).height).toBe('22px');
    expect(checkboxSlot && window.getComputedStyle(checkboxSlot).alignItems).toBe(
      'center',
    );
    expect(titleRow && window.getComputedStyle(titleRow).minHeight).toBe('22px');
    expect(titleRow && window.getComputedStyle(titleRow).alignItems).toBe('center');

    act(() => root.unmount());
  });
});
