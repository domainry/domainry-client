import { setupI18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type { AgentModel } from '@verdent/main/types';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CliModelSummary } from './CliModelSummary';

describe('CliModelSummary', () => {
  it('renders the CLI badge and billing description', () => {
    const model: AgentModel = {
      key: 'codex/gpt-5.6-sol',
      label: 'GPT-5.6-Sol',
      icon: 'codex',
      costMultiplier: 1,
      tagline: '',
      creditsDescription: '',
      source: 'cli',
      cliAgentDisplayName: 'Codex',
    };

    const i18n = setupI18n({ locale: 'en', messages: { en: {} } });
    const markup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <CliModelSummary model={model} />
      </I18nProvider>,
    );

    expect(markup).toContain('GPT-5.6-Sol');
    expect(markup).toContain('Codex-CLI');
    expect(markup).toContain(
      'Runs on your own CLI. Billed by the provider, not from your credits.',
    );
    expect(markup).toContain('Provider: OpenAI');
  });
});
