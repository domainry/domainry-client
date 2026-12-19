import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef } from 'react';

import { logRulesAction, logRulesDisplay } from './logRules';
import { SettingsPageViewModel } from './SettingsPageViewModel';
import { SettingsRulesEditor } from './SettingsRulesEditor';

interface UserRulesSectionProps {
  settingsPageVM: SettingsPageViewModel;
}

export const UserRulesSection = observer(({ settingsPageVM }: UserRulesSectionProps) => {
  useLingui();

  // Display telemetry - only trigger once on initial load
  const displayLoggedRef = useRef(false);
  const changeLoggedRef = useRef(false);
  useEffect(() => {
    if (displayLoggedRef.current) return;
    displayLoggedRef.current = true;
    logRulesDisplay({
      userRulesCreated: !!settingsPageVM.verdentMdContent,
      projectRulesCreated: false,
      planRules: [],
    });
  }, []);

  const handleRulesChange = useCallback(
    (content: string) => {
      const hadRules = !!settingsPageVM.verdentMdContent;
      settingsPageVM.setVerdentMdContentWithAutoSave(content);

      if (!changeLoggedRef.current) {
        changeLoggedRef.current = true;
        logRulesAction({
          page: 'rules',
          target: hadRules ? 'user_update' : 'user_add',
          userRulesCreated: !!content,
          projectRulesCreated: false,
        });
      }
    },
    [settingsPageVM],
  );

  if (settingsPageVM.isLoadingVerdentMd) return null;
  if (settingsPageVM.userRulesUnavailable) return <Trans>User rules are unavailable in this workspace.</Trans>;

  return (
    <div className='flex h-full min-h-0 w-full flex-col pb-5'>
      <div className='flex min-h-0 flex-1 flex-col'>
        <SettingsRulesEditor
          className='min-h-0 flex-1'
          height='100%'
          variant='plain-text'
          value={settingsPageVM.verdentMdContent}
          onChange={handleRulesChange}
          emptyContent={
            <Trans>
              Define how Verdent should behave across all conversations
              <br />
              <br />
              Specify global preferences that guide Verdent's responses, reasoning style, and
              execution behavior.
              <br />
              <br />
              Examples:
              <br />
              - Always respond in English
              <br />
              - Provide clear and concise explanations before code
              <br />
              - Include detailed and well-structured code comments
              <br />
              - Prefer functional and modular programming patterns
              <br />
              - Highlight trade-offs and potential risks
              <br />
              - Suggest improvements or alternative approaches proactively
              <br />- Avoid unnecessary verbosity unless explicitly requested
            </Trans>
          }
        />
      </div>
    </div>
  );
});
