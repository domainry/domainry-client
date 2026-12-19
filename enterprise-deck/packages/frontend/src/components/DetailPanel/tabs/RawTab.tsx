import { Editor } from '@monaco-editor/react';
import type { ConversationMessageData } from '@verdent/main/types';
import { useService } from '@verdent/service-store-sdk';
import type * as monaco from 'monaco-editor';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { SessionModel } from '../../../models/SessionModel';
import { ThemeStore } from '../../../models/theme';
import { ipcService } from '../../../services/IPCService';
import { MonacoThemeInitializer } from '../../FileEditor/workspace/MonacoThemeInitializer';

interface RawTabProps {
  sessionId: string;
  /** When provided, read chatTurns from the session model (works for cloud). */
  session?: SessionModel;
}

export const RawTab: React.FC<RawTabProps> = observer(({ sessionId, session }) => {
  const themeStore = useService(ThemeStore);
  const themeName = themeStore.useStore(() => themeStore.currentThemeName());
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const [messages, setMessages] = useState<ConversationMessageData[]>([]);

  const isCloud = false;

  useEffect(() => {

    const fetchMessages = async () => {
      const response = await ipcService.sessions.getMessages(sessionId);
      setMessages(response || []);
    };
    fetchMessages();
  }, [sessionId, isCloud]);

  const jsonText = useMemo(() => {

    return JSON.stringify(messages, null, 2);
  }, [isCloud, session, session?.chatTurns, messages]);

  const handleEditorMount = useCallback((editor: monaco.editor.IStandaloneCodeEditor) => {
    editorRef.current = editor;
  }, []);

  return (
    <div className='h-full flex flex-col'>
      <MonacoThemeInitializer />
      <div className='flex-1'>
        <Editor
          height='100%'
          defaultLanguage='json'
          value={jsonText}
          theme={themeName}
          options={{
            readOnly: true,
            minimap: { enabled: false },
            lineNumbers: 'on',
            folding: true,
            foldingStrategy: 'indentation',
            wordWrap: 'on',
            scrollBeyondLastLine: false,
            fontSize: 12,
            tabSize: 2,
            automaticLayout: true,
            scrollbar: {
              verticalScrollbarSize: 8,
              horizontalScrollbarSize: 8,
            },
          }}
          onMount={handleEditorMount}
        />
      </div>
    </div>
  );
});
