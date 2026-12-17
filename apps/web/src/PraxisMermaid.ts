import type { DiagramPlugin, MermaidPluginOptions } from 'praxis-mermaid';

// Streamdown reads plugin metadata synchronously, including for plain text messages.
export function createMermaidPlugin(options?: MermaidPluginOptions): DiagramPlugin {
  return {
    name: 'mermaid',
    type: 'diagram',
    language: 'mermaid',
    getMermaid(config) {
      return {
        initialize(next) { config = next; },
        async render(id, source) {
          const settings = config;
          const plugin = await import('praxis-mermaid');
          return plugin.createMermaidPlugin(options).getMermaid(settings).render(id, source);
        },
      };
    },
  };
}

export const mermaid = createMermaidPlugin();
