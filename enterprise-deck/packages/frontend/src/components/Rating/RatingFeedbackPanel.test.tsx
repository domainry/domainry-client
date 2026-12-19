import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@verdent/design/icons', () => ({
  StarFilledIcon: (props: React.SVGProps<SVGSVGElement>) => (
    <svg data-testid='star-icon' {...props} />
  ),
}));

vi.mock('@verdent/design/v2', () => ({
  Button: ({ children, variant, size, className, onPress, isDisabled }: React.PropsWithChildren<{
    variant: string;
    size?: number;
    className?: string;
    onPress: () => void;
    isDisabled?: boolean;
  }>) => (
    <button
      type='button'
      className={className}
      data-size={size}
      data-variant={variant}
      disabled={isDisabled}
      onClick={onPress}
    >
      {children}
    </button>
  ),
  Select: ({
    label,
    children,
    popoverProps,
    classNames,
    onSelectionChange,
    triggerTestId,
  }: React.PropsWithChildren<{
    label: React.ReactNode;
    popoverProps?: { style?: { zIndex?: number } };
    classNames?: { trigger?: string; value?: string; popoverContent?: string };
    onSelectionChange?: (keys: Set<string>) => void;
    triggerTestId?: string;
  }>) => {
    const [isOpen, setIsOpen] = React.useState(false);

    return (
      <label
        data-popover-z-index={popoverProps?.style?.zIndex}
        data-popover-content-class={classNames?.popoverContent}
        data-trigger-class={classNames?.trigger}
        data-value-class={classNames?.value}
      >
        {label}
        <button data-testid={triggerTestId} type='button' onClick={() => setIsOpen(true)}>
          Open issue type
        </button>
        {isOpen && <div role='listbox'>Issue type options</div>}
        <select onChange={() => onSelectionChange?.(new Set(['other']))}>{children}</select>
      </label>
    );
  },
  SelectItem: ({ children }: React.PropsWithChildren) => <option>{children}</option>,
  Textarea: ({ label, value, classNames, onValueChange }: {
    label: React.ReactNode;
    value: string;
    classNames?: { inputWrapper?: string };
    onValueChange: (value: string) => void;
  }) => (
    <label>
      {label}
      <textarea
        className={classNames?.inputWrapper}
        value={value}
        onChange={event => onValueChange(event.target.value)}
      />
    </label>
  ),
}));

import { RATING_ISSUE_TYPES, RatingFeedbackPanel } from './RatingFeedbackPanel';

describe('RatingFeedbackPanel', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    i18n.loadAndActivate({ locale: 'en', messages: {} });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  function render(element: React.ReactNode) {
    root.render(<I18nProvider i18n={i18n}>{element}</I18nProvider>);
  }

  it('renders the selected stars and low-rating fields inline', async () => {
    await act(async () =>
      render(
        <RatingFeedbackPanel
          starCount={2}
          onStarCountChange={vi.fn()}
          onSkip={vi.fn()}
          onSubmit={vi.fn()}
        />,
      ),
    );

    expect(container.querySelector('[data-rating-feedback-panel]')).not.toBeNull();
    expect(container.querySelectorAll('[data-testid="star-icon"]')).toHaveLength(5);
    expect(container.querySelectorAll('[data-active="true"]')).toHaveLength(2);
    expect(container.textContent).toContain('Issue type (optional)');
    expect(container.textContent).toContain('Comment (optional)');
    expect(container.querySelector('button[data-variant="primary"]')).not.toBeNull();
    expect(container.querySelector('[data-popover-z-index="100002"]')).not.toBeNull();
  });

  it('uses the popover panel, dropdown, and standard button styles', async () => {
    await act(async () =>
      render(
        <RatingFeedbackPanel
          starCount={2}
          onStarCountChange={vi.fn()}
          onSkip={vi.fn()}
          onSubmit={vi.fn()}
        />,
      ),
    );

    expect(
      container
        .querySelector('[data-rating-feedback-panel]')
        ?.classList.contains('!rounded-[12px]'),
    ).toBe(true);
    expect(
      container.querySelector('[data-rating-feedback-panel]')?.classList.contains('popover'),
    ).toBe(true);
    expect(container.querySelector('[data-trigger-class="rounded-[8px]"]')).not.toBeNull();
    expect(
      container.querySelector('[data-popover-content-class~="popover-dropdown"]'),
    ).not.toBeNull();
    expect(container.querySelector('textarea')?.classList.contains('rounded-[8px]')).toBe(true);
    const skipButton = container.querySelector('button[data-variant="outline"]');
    expect(skipButton?.getAttribute('data-size')).toBe('28');
    const submitButton = container.querySelector('button[data-variant="primary"]');
    expect(submitButton?.getAttribute('data-size')).toBe('28');
  });

  it('puts the issue-type test id on the interactive trigger', async () => {
    await act(async () =>
      render(
        <RatingFeedbackPanel
          starCount={2}
          onStarCountChange={vi.fn()}
          onSkip={vi.fn()}
          onSubmit={vi.fn()}
          testIdPrefix='assistant-feedback'
        />,
      ),
    );

    const trigger = container.querySelector<HTMLButtonElement>(
      '[data-testid="assistant-feedback-issue-type-trigger"]',
    );
    expect(trigger).not.toBeNull();

    await act(async () => trigger?.click());
    expect(container.querySelector('[role="listbox"]')).not.toBeNull();
  });

  it('uses the configured issue enum values and labels', () => {
    expect(RATING_ISSUE_TYPES).toHaveLength(10);
    expect(RATING_ISSUE_TYPES.at(-1)?.value).toBe('other');
    expect(RATING_ISSUE_TYPES.at(-1)?.label).toEqual(
      expect.objectContaining({ message: 'Other' }),
    );
  });

  it('hides issue type for a high rating and excludes it from submit', async () => {
    const onSubmit = vi.fn();
    await act(async () =>
      render(
        <RatingFeedbackPanel
          starCount={5}
          showIssueType={false}
          onStarCountChange={vi.fn()}
          onSkip={vi.fn()}
          onSubmit={onSubmit}
        />,
      ),
    );

    expect(container.textContent).not.toContain('Issue type');
    const textarea = container.querySelector('textarea');
    await act(async () => {
      if (textarea) {
        const valueSetter = Object.getOwnPropertyDescriptor(
          HTMLTextAreaElement.prototype,
          'value',
        )?.set;
        valueSetter?.call(textarea, 'Looks good');
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await act(async () => {
      Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Submit')?.click();
    });

    expect(onSubmit).toHaveBeenCalledWith({ issueType: undefined, comment: 'Looks good' });
  });

  it('leaves skip and submit behavior to callbacks', async () => {
    const onSkip = vi.fn();
    const onSubmit = vi.fn();
    await act(async () =>
      render(
        <RatingFeedbackPanel
          starCount={3}
          onStarCountChange={vi.fn()}
          onSkip={onSkip}
          onSubmit={onSubmit}
        />,
      ),
    );

    const buttons = Array.from(container.querySelectorAll('button'));
    await act(async () => buttons.find(button => button.textContent === 'Skip comment')?.click());
    await act(async () => buttons.find(button => button.textContent === 'Submit')?.click());

    expect(onSkip).toHaveBeenCalledOnce();
    expect(onSubmit).toHaveBeenCalledWith({ issueType: undefined, comment: '' });
  });

  it('changes stars while preserving the low-rating issue draft', async () => {
    const onSubmit = vi.fn();

    function Probe() {
      const [starCount, setStarCount] = React.useState(2);
      return (
        <RatingFeedbackPanel
          starCount={starCount}
          showIssueType={starCount <= 3}
          onStarCountChange={setStarCount}
          onSkip={vi.fn()}
          onSubmit={onSubmit}
        />
      );
    }

    await act(async () => render(<Probe />));
    await act(async () => {
      container.querySelector('select')?.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-rating-value="4"]')?.click(),
    );

    expect(container.textContent).not.toContain('Issue type');
    expect(container.querySelectorAll('[data-active="true"]')).toHaveLength(4);

    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-rating-value="2"]')?.click(),
    );
    expect(container.textContent).toContain('Issue type');

    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find(button => button.textContent === 'Submit')
        ?.click();
    });
    expect(onSubmit).toHaveBeenCalledWith({ issueType: 'other', comment: '' });
  });

  it('disables star changes while submitting', async () => {
    await act(async () =>
      render(
        <RatingFeedbackPanel
          starCount={3}
          isSubmitting
          onStarCountChange={vi.fn()}
          onSkip={vi.fn()}
          onSubmit={vi.fn()}
        />,
      ),
    );

    expect(
      Array.from(container.querySelectorAll<HTMLButtonElement>('[data-rating-value]')).every(
        button => button.disabled,
      ),
    ).toBe(true);
  });
});
