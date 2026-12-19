import { describe, expect, it } from 'vitest';
import {
  getBrowserPageContext,
  getBrowserToolPresentation,
} from './browserToolPresentation';

describe('getBrowserToolPresentation', () => {
  it('uses screenshot page metadata instead of the raw result text', () => {
    const presentation = getBrowserToolPresentation(
      'browser_screenshot',
      { tab_id: 1 },
      [
        'Screenshot attached as an image (png, 1200x800 px).',
        'Page: "Verdent" @ http://localhost:4521/?token=secret',
        'Viewport text: ignored',
      ].join('\n'),
    );

    expect(presentation).toEqual({
      label: 'Captured Verdent',
      detail: 'Captured the current Verdent page.',
    });
  });

  it('names the clicked element when the browser reports readable text', () => {
    const presentation = getBrowserToolPresentation(
      'browser_input',
      { action: 'click', element_id: 2 },
      JSON.stringify({ ok: true, matched_text: 'Save changes' }),
      { title: 'Settings' },
    );

    expect(presentation.label).toBe('Clicked “Save changes” on Settings');
  });

  it('does not expose typed text in the completed action', () => {
    const presentation = getBrowserToolPresentation(
      'browser_input',
      { action: 'type', text: 'secret' },
      JSON.stringify({ ok: true, matched_text: 'secret' }),
    );

    expect(presentation.label).toBe('Typed on page');
    expect(presentation.label).not.toContain('secret');
  });

  it('describes an empty tab list as a completed result', () => {
    const presentation = getBrowserToolPresentation(
      'browser_list_tabs',
      {},
      JSON.stringify({ tabs: [] }),
    );

    expect(presentation).toEqual({
      label: 'Found 0 browser tabs',
      detail: 'No browser tabs were open.',
    });
  });

  it('describes the clicked target and page for evaluation scripts', () => {
    const presentation = getBrowserToolPresentation(
      'browser_eval',
      {
        tab_id: 4,
        expression:
          "Array.from(document.querySelectorAll('button')).find(el => el.textContent?.includes('赛程'))?.click()",
      },
      JSON.stringify({ ok: true, type: 'undefined' }),
      { title: '世界杯赛程与比分中心' },
    );

    expect(presentation.label).toBe('Clicked “赛程” on 世界杯赛程与比分中心');
  });

  it('uses the known tab title when evaluating page content', () => {
    const presentation = getBrowserToolPresentation(
      'browser_eval',
      { tab_id: 4, expression: 'document.body.innerText' },
      JSON.stringify({ ok: true, type: 'string', value: 'page content' }),
      { title: '世界杯赛程与比分中心' },
    );

    expect(presentation.label).toBe('Read page text on 世界杯赛程与比分中心');
  });

  it('resolves page context from earlier browser tab results', () => {
    const context = getBrowserPageContext(
      [
        {
          type: 'toolCall',
          toolName: 'browser_list_tabs',
          toolResult: JSON.stringify({
            tabs: [
              {
                tab_id: 4,
                title: '世界杯赛程与比分中心',
                url: 'http://127.0.0.1:4173/schedule.html',
              },
            ],
          }),
        },
      ],
      4,
    );

    expect(context).toEqual({
      title: '世界杯赛程与比分中心',
      url: '127.0.0.1/schedule.html',
    });
  });
});
