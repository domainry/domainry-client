import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ClarificationTool from './ClarificationTool';
import { CLARIFICATION_CONTROL_REVEAL_MAX_DELAY_MS } from './clarificationPresentation';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@/components/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

type ClarificationToolMessage = AgentWorkingTreeToolCallMessage<'clarification_tool'>;

function makeTool(overrides: Partial<ClarificationToolMessage> = {}): ClarificationToolMessage {
  return {
    id: 'clarification-1',
    type: 'toolCall',
    toolName: 'clarification_tool',
    toolInput: null,
    toolStatus: 'streaming',
    ...overrides,
  };
}

describe('ClarificationTool streaming presentation', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    i18n.loadAndActivate({ locale: 'en', messages: {} });
    window.scrollTo = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  const renderTool = async (tool: ClarificationToolMessage) => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ClarificationTool tool={tool} />
        </I18nProvider>,
      );
    });
  };

  it('reveals partial question input before question_type and later options arrive', async () => {
    await renderTool(
      makeTool({
        toolInput: {
          questions: [{ question: 'Which World Cup site' }],
        },
      } as Partial<ClarificationToolMessage>),
    );

    expect(container.textContent).toContain('Which World Cup site');
    expect(container.textContent).not.toContain('Live scores');
    expect(container.querySelector('.streaming-segment-fade')).not.toBeNull();
    const streamingQuestionParagraph =
      container.querySelector<HTMLElement>('.question-title p');
    expect(window.getComputedStyle(streamingQuestionParagraph as HTMLElement).marginTop).toBe('0px');
    expect(window.getComputedStyle(streamingQuestionParagraph as HTMLElement).marginBottom).toBe(
      '0px',
    );

    await renderTool(
      makeTool({
        toolInput: {
          questions: [
            {
              question: 'Which World Cup site should be built?',
              question_type: 'single',
              options: ['News and fixtures'],
            },
          ],
        },
      }),
    );

    expect(container.textContent).toContain('News and fixtures');
    expect(container.textContent).not.toContain('Live scores');

    await renderTool(
      makeTool({
        toolInput: {
          questions: [
            {
              question: 'Which World Cup site should be built?',
              question_type: 'single',
              options: ['News and fixtures', 'Live scores'],
            },
          ],
        },
      }),
    );

    const liveScores = Array.from(container.querySelectorAll('.streaming-segment-fade')).find(
      element => element.textContent === 'Live scores',
    );
    expect(liveScores).toBeDefined();
  });

  it('does not start a fake presentation when a completed request first mounts', async () => {
    await renderTool(
      makeTool({
        toolStatus: 'calling',
        userPendingStatus: 'pending',
        toolInput: {
          questions: [
            {
              question: 'Which World Cup site should be built?',
              question_type: 'single',
              options: ['News and fixtures', 'Live scores'],
            },
          ],
        },
      }),
    );

    expect(container.textContent).toContain('Which World Cup site should be built?');
    expect(container.textContent).toContain('Live scores');
    expect(container.querySelector('.streaming-segment-fade')).toBeNull();
    const completedQuestionParagraph =
      container.querySelector<HTMLElement>('.question-title p');
    expect(window.getComputedStyle(completedQuestionParagraph as HTMLElement).marginTop).toBe('0px');
    expect(window.getComputedStyle(completedQuestionParagraph as HTMLElement).marginBottom).toBe(
      '0px',
    );
  });

  it('does not reserve collapsed summary spacing when a submitted response has no displayable answer', async () => {
    await renderTool(
      makeTool({
        toolStatus: 'success',
        userPendingStatus: 'done',
        toolInput: {
          questions: [
            {
              question: 'Which World Cup site should be built?',
              question_type: 'single',
              options: ['News and fixtures', 'Live scores'],
            },
          ],
        },
        userResponse: {
          result: [
            {
              question: 'Which World Cup site should be built?',
              answerList: [],
            },
          ],
        },
      }),
    );

    expect(container.textContent).toContain('Submitted');
    expect(container.querySelector('[data-clarification-collapsed-summary]')).toBeNull();
  });

  it('keeps the collapsed summary when a submitted answer is displayable', async () => {
    await renderTool(
      makeTool({
        toolStatus: 'success',
        userPendingStatus: 'done',
        toolInput: {
          questions: [
            {
              question: 'Which World Cup site should be built?',
              question_type: 'single',
              options: ['News and fixtures', 'Live scores'],
            },
          ],
        },
        userResponse: {
          result: [
            {
              question: 'Which World Cup site should be built?',
              answerList: [{ type: 'select', index: 1, text: 'Live scores' }],
            },
          ],
        },
      }),
    );

    expect(container.querySelector('[data-clarification-collapsed-summary]')).not.toBeNull();
    expect(container.textContent).toContain('Live scores');
  });

  it('reveals final controls quickly without repainting them after the animation settles', async () => {
    vi.useFakeTimers();
    try {
      const completeInput = {
        questions: [
          {
            question: 'Which World Cup site should be built?',
            question_type: 'single' as const,
            options: ['News and fixtures', 'Live scores'],
          },
        ],
      };
      await renderTool(makeTool({ toolInput: completeInput }));

      const preloadedAdditionalInfo = container.querySelector<HTMLElement>(
        '[data-clarification-additional-info]',
      );
      const preloadedFooter = container.querySelector<HTMLElement>('[data-clarification-footer]');
      const preloadedSubmitButton = Array.from(
        preloadedFooter?.querySelectorAll('button') ?? [],
      ).find(button => button.textContent?.includes('Submit'));

      expect(container.textContent).toContain('Live scores');
      expect(preloadedAdditionalInfo).not.toBeNull();
      expect(preloadedFooter).not.toBeNull();
      expect(preloadedAdditionalInfo?.querySelector('button')?.disabled).toBe(true);
      expect(preloadedSubmitButton?.disabled).toBe(true);
      expect(Array.from(container.querySelectorAll('button')).every(button => button.disabled)).toBe(
        true,
      );

      await renderTool(
        makeTool({
          toolStatus: 'calling',
          userPendingStatus: 'pending',
          toolInput: completeInput,
        }),
      );

      const additionalInfo = container.querySelector<HTMLElement>(
        '[data-clarification-additional-info]',
      );
      const footer = container.querySelector<HTMLElement>('[data-clarification-footer]');
      const submitButton = Array.from(footer?.querySelectorAll('button') ?? []).find(button =>
        button.textContent?.includes('Submit'),
      );
      expect(additionalInfo).toBe(preloadedAdditionalInfo);
      expect(footer).toBe(preloadedFooter);
      expect(additionalInfo?.querySelector('button')?.disabled).toBe(false);
      expect(submitButton).toBe(preloadedSubmitButton);
      expect(submitButton?.disabled).toBe(false);
      expect(additionalInfo?.classList.contains('streaming-segment-fade')).toBe(true);
      expect(footer?.classList.contains('streaming-segment-fade')).toBe(true);
      expect(additionalInfo?.classList.contains('streaming-layout-reveal')).toBe(true);
      expect(footer?.classList.contains('streaming-layout-reveal')).toBe(true);

      const readDelay = (element: HTMLElement | null) =>
        Number.parseFloat(element?.style.getPropertyValue('--streaming-segment-delay') ?? '0');
      expect(readDelay(footer)).toBeGreaterThan(readDelay(additionalInfo));
      expect(readDelay(additionalInfo)).toBeLessThanOrEqual(
        CLARIFICATION_CONTROL_REVEAL_MAX_DELAY_MS + 200,
      );
      expect(readDelay(footer) - readDelay(additionalInfo)).toBeLessThanOrEqual(48);

      await act(async () => {
        vi.advanceTimersByTime(1_001);
      });

      expect(container.querySelector('[data-clarification-additional-info]')).toBe(additionalInfo);
      expect(container.querySelector('[data-clarification-footer]')).toBe(footer);
      expect(footer?.classList.contains('streaming-segment-fade')).toBe(true);
      expect(footer?.classList.contains('streaming-layout-reveal')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
