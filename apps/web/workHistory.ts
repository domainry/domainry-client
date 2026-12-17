import type { Plugin } from 'vite';

// The ordinary turn header defaults to an interactive trigger even when the
// work renderer filters out every row. Use its own visibility projection.
export function workHistory(componentPath: string): Plugin {
  return {
    name: 'praxis-work-history',
    enforce: 'pre',
    transform(source, id) {
      if (id !== componentPath) return;
      const start = source.indexOf('function ConversationWorkSegmentFlow(');
      const end = source.indexOf('function ConversationTurnFlow(', start);
      const flow = source.slice(start, end);
      const triggers = /<AssistantHistoryStatus\b/g;
      if (start < 0 || end < 0 || flow.match(triggers)?.length !== 2 ||
          !flow.includes('const shouldShowHistoryStatus =')) {
        throw new Error('Conversation work segment changed. Check history trigger visibility.');
      }
      const updated = flow.replace('const shouldShowHistoryStatus =',
        `const visibleHistory = useConversationAssistantWorkItems(segment.assistantHistoryRows, context);
  const canToggleHistory = !segment.assistantHistoryDefaultOpen && visibleHistory.length > 0;
  const shouldShowHistoryStatus =`)
        .replace(triggers, '<AssistantHistoryStatus collapsible={canToggleHistory}');
      return source.slice(0, start) + updated + source.slice(end);
    },
  };
}
