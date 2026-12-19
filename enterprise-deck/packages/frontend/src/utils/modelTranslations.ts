import { t } from '@lingui/core/macro';

interface ModelTranslations {
  description: string;
  tagline: string;
  creditsDescription: string;
}

export const getModelTranslations = (modelKey: string): ModelTranslations | undefined => {
  const translations: Record<string, ModelTranslations> = {
    'claude-opus-4-6': {
      description: t`The latest Claude model delivers exceptional performance across diverse tasks, with optimized core capabilities and a refined architecture that excels at logical reasoning, content generation and professional domain analysis, alongside stable, high-quality output and strong practical adaptability.`,
      tagline: t`The latest Claude model with outstanding task performance`,
      creditsDescription: t`About 84 model requests/100 credits`,
    },
    'claude-opus-4-6-1m': {
      description: t`The latest Claude model delivers exceptional performance across diverse tasks: it features optimized core capabilities and a refined architecture that excels at logical reasoning, content generation and professional domain analysis, paired with stable, high-quality output, strong practical adaptability and 1M context support.`,
      tagline: t`Outstanding performance for long and complex tasks with 1M context support`,
      creditsDescription: t`About 84 model requests/100 credits`,
    },
    'claude-opus-4-5@20251101': {
      description: t`Anthropic's top-tier model built for deep reasoning, complex problem-solving, and high-quality multilingual generation.`,
      tagline: t`Great for deep coding tasks and problem-solving`,
      creditsDescription: t`About 140 model requests/100 credits`,
    },
    'claude-sonnet-4-6': {
      description: t`Claude Sonnet 4.6 is the most capable Sonnet model. It's a full upgrade across coding, computer use, long-context reasoning, agent planning, knowledge work, and design.`,
      tagline: t`Balanced for complex tasks and cost`,
      creditsDescription: t`About 140 model requests/100 credits`,
    },
    'claude-sonnet-4-6-1m': {
      description: t`Claude Sonnet 4.6 is the most capable Sonnet model yet, delivering upgraded performance across coding, reasoning, planning, and design, with a 1M-token context window in beta.`,
      tagline: t`Balanced for complex tasks and cost`,
      creditsDescription: t`About 140 model requests/100 credits`,
    },
    'claude-sonnet-4-5@20250929': {
      description: t`Anthropic's compact, high-performance model built for fast, capable reasoning and multilingual tasks.`,
      tagline: t`Balanced for complex tasks and cost`,
      creditsDescription: t`About 140 model requests/100 credits`,
    },
    'claude-haiku-4-5@20251001': {
      description: t`Anthropic's fastest model with extended thinking support. One-third the cost of Sonnet 4 with comparable coding performance.`,
      tagline: t`Fast and efficient for simple tasks`,
      creditsDescription: t`About 420 model requests/100 credits`,
    },
    'gemini-3.1-pro-preview': {
      description: t`Gemini 3.1 Pro is the most advanced reasoning model in the Gemini family, built to solve complex problems. It can understand large datasets and multimodal inputs — including text, audio, images, video, PDFs, and even full code repositories.`,
      tagline: t`Capable of solving complex problems`,
      creditsDescription: t`About 217 model requests/100 credits`,
    },
    'gemini-3-flash-preview': {
      description: t`Get Gemini 3 Pro's level of reasoning with Flash-level latency and efficiency – at a fraction of the cost.`,
      tagline: t`Flash-level latency and efficiency (Beta)`,
      creditsDescription: t`About 864 model requests/100 credits`,
    },
    'gpt-5.4': {
      description: t`GPT-5.4 is a flagship model for professional work, integrating reasoning, coding, and agentic workflows to complete complex tasks more efficiently across tools and office software environments.`,
      tagline: t`Efficient frontier model for professional work. May be slow due to provider resource limits`,
      creditsDescription: t`About 230 model requests/100 credits`,
    },
    'gpt-5.3-codex': {
      description: t`GPT-5.3-Codex combines top-tier coding with advanced reasoning, runs 25% faster, and evolves into an agent that handles complex, long-running tasks with real-time guidance.`,
      tagline: t`Optimized for agentic coding tasks`,
      creditsDescription: t`About 230 model requests/100 credits`,
    },
    'gpt-5.2': {
      description: t`GPT 5.2 is the smartest GPT-5 model, excelling in general intelligence, multimodal tasks, code/UI generation, tool use, and spreadsheet handling.`,
      tagline: t`Excels in AI, code, multimodal tasks. May be slow due to provider resource limits (Beta)`,
      creditsDescription: t`About 230 model requests/100 credits`,
    },
    'gpt-5': {
      description: t`OpenAI’s general-purpose GPT-5 model for reasoning, coding, and multimodal tasks.`,
      tagline: t`Excellent for reasoning and creativity. May be slow due to provider resource limits (Beta)`,
      creditsDescription: t`About 320 model requests/100 credits`,
    },
    'gpt-5.2-codex': {
      description: t`GPT 5.2 Codex is a next-gen coding agent on Codex for complex, long-running tasks, offering faster, token-efficient performance.`,
      tagline: t`Fast and token-efficient for complex, long-running tasks. May be slow due to provider resource limits (Beta)`,
      creditsDescription: t`About 230 model requests/100 credits`,
    },
    'gpt-5-codex': {
      description: t`OpenAI's code-focused GPT-5 variant optimized for programming and debugging.`,
      tagline: t`Suitable for coding and debugging. May be slow due to provider resource limits (Beta)`,
      creditsDescription: t`About 320 model requests/100 credits`,
    },
    'gpt-5.1-codex-max': {
      description: t`GPT-5.1-Codex-Max is a next-gen coding agent on Codex for complex, long-running tasks, offering faster, token-efficient performance.`,
      tagline: t`For complex, long-running tasks, fast and token-efficient`,
      creditsDescription: t`About 186 model requests/100 credits`,
    },
    'gpt-5.1': {
      description: t`An upgraded version of GPT-5 that balances frontier-level intelligence with high speed across agentic and coding tasks.`,
      tagline: t`Stronger Coding Capabilities. May be slow due to provider resource limits (Beta)`,
      creditsDescription: t`About 320 model requests/100 credits`,
    },
    'glm-5': {
      description: t`GLM-5 is designed for system-level engineering, excelling at long-running tasks, precise execution, and asynchronous workflows across complex codebases.`,
      tagline: t`System-level agentic coding for long-running and precise execution`,
      creditsDescription: t`About 339 model requests/100 credits`,
    },
    'MiniMax-M2.5': {
      description: t`MiniMax M2.5 delivers fast, efficient coding, deep research, Excel workflows, and document summarization with reliable reasoning.`,
      tagline: t`Fast coding, research, and document workflows`,
      creditsDescription: t`About 1443 model requests/100 credits`,
    },
    'MiniMax-M2.7': {
      description: t`M2.7 delivers robust agentic instruction-following, multi-skill orchestration, and strong engineering plus office automation capabilities for complex, multi-step workflows.`,
      tagline: t`Reliable multi-skill agent workflows`,
      creditsDescription: t`About 1443 model requests/100 credits`,
    },
    'kimi-k2.5': {
      description: t`Kimi K2.5 extends K2 with continued pretraining on ~15T mixed text and visual tokens. As a native multimodal model, it delivers state-of-the-art coding, vision, and agent-swarm intelligence.`,
      tagline: t`A native multimodal model with agent swarm intelligence`,
      creditsDescription: t`About 596 model requests/100 credits`,
    },
    'kimi-k2-thinking-turbo': {
      description: t`Moonshot AI's high-speed thinking model with broad agentic and reasoning capabilities, engineered for deep and complex reasoning tasks at enhanced speed.`,
      tagline: t`Lightning-fast model for coding (Beta)`,
      creditsDescription: t`About 329 model requests/100 credits`,
    },
  };

  return translations[modelKey];
};

export const getTranslatedModelField = (
  modelKey: string,
  field: keyof ModelTranslations,
  remoteValue?: string,
): string => {
  const translations = getModelTranslations(modelKey);
  return remoteValue ?? translations?.[field] ?? '';
};
