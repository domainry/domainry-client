import '@tiptap/core';

declare module '@tiptap/core' {
  interface Storage {
    mentionHint: {
      hint: string | null;
    };
  }

  interface Commands<ReturnType> {
    mentionHint: {
      setMentionHint: (hint: string | null) => ReturnType;
    };
  }
}
