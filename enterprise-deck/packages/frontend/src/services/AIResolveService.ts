/**
 * AIResolveService - Lightweight service for AI-assisted error resolution
 *
 * Directly uses Session API to send messages, no need to maintain
 * ChatboxController reference.
 */

import { splitTextToParagraphs } from '../components/RichTextEditor/textUtils';
import { appController } from '../models/AppController';

export interface AIResolveContext {
  /** Error title or type */
  title: string;
  /** Detailed error message or description */
  message: string;
  /** Additional context (e.g., file path, language, command) */
  context?: string;
  /** Source component that triggered the AI resolve */
  source?: string;
}

class AIResolveService {
  /**
   * Check if AI resolve is available (has active project and workspace)
   */
  get isAvailable(): boolean {
    return !!appController.activeProject?.activeWorkspace;
  }

  /**
   * Build a structured prompt for AI resolution
   */
  private buildPrompt(ctx: AIResolveContext): string {
    const parts: string[] = [];

    parts.push(`I'm encountering an issue that needs your help:\n`);
    parts.push(`**${ctx.title}**\n`);
    parts.push(`\`\`\`\n${ctx.message}\n\`\`\``);

    if (ctx.context) {
      parts.push(`\n**Additional Context:**\n${ctx.context}`);
    }

    parts.push(`\n\nPlease help me understand and resolve this issue.`);

    return parts.join('\n');
  }

  /**
   * Send error context to the chat panel for AI resolution
   * Always creates a new session for each resolve request
   * @returns true if message was sent, false if not available
   */
  async resolve(ctx: AIResolveContext): Promise<boolean> {
    const project = appController.activeProject;
    const workspace = project?.activeWorkspace;

    if (!project || !workspace) {
      console.warn('[AIResolveService] No active project/workspace');
      return false;
    }

    const prompt = this.buildPrompt(ctx);

    // Build user message content
    const messageBody = {
      content: [
        {
          type: 'paragraph' as const,
          content: [{ type: 'text' as const, text: prompt }],
        },
      ],
      thinkLevel: 0,
      mode: 'normal' as const,
    };

    try {
      // Always create a new session
      const session = await workspace.createSession();
      if (!session) {
        console.error('[AIResolveService] Failed to create session');
        return false;
      }
      project.selectSession(session.id);

      await session.sendMessage(messageBody, [], { source: 'ai_resolve', page: 'chat' });
      return true;
    } catch (error) {
      console.error('[AIResolveService] Failed to send message:', error);
      return false;
    }
  }

  /**
   * Fill the new task draft input box with content (without sending)
   * Creates a new task view and populates the input field
   * @returns true if draft was filled, false if not available
   */
  fillDraft(ctx: AIResolveContext): boolean {
    const project = appController.activeProject;
    const workspace = project?.activeWorkspace;

    if (!project || !workspace) {
      return false;
    }
    const prompt = this.buildPrompt(ctx);
    workspace.setNewTaskContent(splitTextToParagraphs(prompt), []);

    workspace.deselectSession();

    return true;
  }
}

// Global singleton
export const aiResolveService = new AIResolveService();
