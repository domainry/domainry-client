import { describe, expect, it } from 'vitest';
import {
  formatSubagentModelName,
  getDynamicSubagentDisplayName,
  getDynamicSubagentModelKey,
  getSubagentRequests,
  resolveSubagentName,
} from './subagentNaming';

describe('subagent naming', () => {
  it('keeps the exact configured name when the user explicitly mentions a subagent', () => {
    expect(
      resolveSubagentName({
        mentionedName: 'Multi-Model Planner',
        generatedName: 'World Cup planner',
        task: 'Create a plan for the World Cup website.',
        configuredName: 'Multi-Model Planner',
      }),
    ).toBe('Multi-Model Planner');
  });

  it('uses the concise intent name supplied for an autonomous subagent', () => {
    expect(
      resolveSubagentName({
        generatedName: '  世界杯数据核验  ',
        task: '请检查世界杯网站的数据来源和准确性。',
        configuredName: 'Verifier',
      }),
    ).toBe('世界杯数据核验');
    expect(
      resolveSubagentName({
        generatedName: 'World Cup API source verification',
        task: 'Verify the World Cup API source.',
        configuredName: 'Verifier',
      }),
    ).toBe('World Cup API source');
  });

  it('rejects generic category and ordinal names', () => {
    expect(
      resolveSubagentName({
        generatedName: 'Design one',
        task: 'Create a World Cup data dashboard with live scores.',
        configuredName: 'General',
      }),
    ).toBe('World Cup data dashboard');
  });

  it('derives a concise intent name for legacy calls without a supplied name', () => {
    expect(
      resolveSubagentName({
        task: '请帮我设计世界杯数据看板，覆盖赛程和积分榜。',
        configuredName: 'General',
      }),
    ).toBe('世界杯数据看板');
    expect(
      resolveSubagentName({
        task: 'Build a retro snake game with keyboard controls.',
        configuredName: 'General',
      }),
    ).toBe('Retro snake game');
  });

  it('reads an intent name from both single and batched spawn requests', () => {
    expect(
      getSubagentRequests({
        subagent_type: 'general',
        task: 'Check the API.',
        display_name: 'API check',
      }),
    ).toEqual([
      {
        subagentType: 'general',
        task: 'Check the API.',
        generatedName: 'API check',
      },
    ]);

    expect(
      getSubagentRequests({
        requests: [
          {
            subagent_type: 'general',
            task: 'Check the UI.',
            display_name: 'UI check',
          },
          {
            subagent_type: 'Verifier',
            task: 'Verify the data.',
            display_name: 'Data verification',
          },
        ],
      }),
    ).toEqual([
      {
        subagentType: 'general',
        task: 'Check the UI.',
        generatedName: 'UI check',
      },
      {
        subagentType: 'Verifier',
        task: 'Verify the data.',
        generatedName: 'Data verification',
      },
    ]);
  });

  it('hides dynamic reviewer internals behind concise user-facing names', () => {
    expect(getDynamicSubagentDisplayName('code-reviewer-gemini-3.1-pro-preview')).toBe(
      'Code Reviewer',
    );
    expect(getDynamicSubagentDisplayName('plan-generator-claude-opus-4-6')).toBe(
      'Plan Generator',
    );
    expect(getDynamicSubagentModelKey('code-reviewer-gemini-3.1-pro-preview', 'code-reviewer-')).toBe(
      'gemini-3.1-pro-preview',
    );
    expect(formatSubagentModelName('gemini-3.1-pro-preview')).toBe('Gemini 3.1 Pro Preview');
  });
});
