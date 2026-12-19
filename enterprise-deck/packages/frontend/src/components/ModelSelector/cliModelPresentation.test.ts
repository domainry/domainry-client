import { describe, expect, it } from 'vitest';
import { getCliModelProviderLabel } from './cliModelPresentation';

describe('getCliModelProviderLabel', () => {
  it('keeps the provider supplied by the CLI model metadata', () => {
    expect(
      getCliModelProviderLabel({
        modelKey: 'claude-code/openrouter/sonnet',
        label: 'Claude Sonnet',
        icon: 'claude',
        providerLabel: 'OpenRouter',
      }),
    ).toBe('OpenRouter');
  });

  it('infers the production provider label from Codex metadata', () => {
    expect(
      getCliModelProviderLabel({
        modelKey: 'codex/gpt-5.6-sol',
        label: 'GPT-5.6-Sol',
        icon: 'codex',
      }),
    ).toBe('OpenAI');
  });

  it('prefers a provider encoded in an OpenCode model key over its agent icon', () => {
    expect(
      getCliModelProviderLabel({
        modelKey: 'opencode/groq/openai/gpt-oss-120b',
        label: 'groq/openai/gpt-oss-120b',
        icon: 'opencode',
      }),
    ).toBe('Groq');
  });
});
