import { AssistantAvatar } from '@/components/ChatMessage/components/MessageList/assistant-message/AssistantAvatar';
import type { AvatarColor } from '@/components/SettingsPage/AnimatedAvatar';
import { personalizationStore } from '@/models/PersonalizationStore';
import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';

export const ManagerBuiltinGreeting = observer(function ManagerBuiltinGreeting({
  roleName: roleNameProp,
  avatarColor: avatarColorProp,
  customAvatar: customAvatarProp,
  showExamplesHint = true,
}: {
  roleName?: string;
  avatarColor?: string;
  customAvatar?: string;
  showExamplesHint?: boolean;}) {
  const { roleName: storeRoleName, avatarColor: storeAvatarColor, customAvatar: storeCustomAvatar } = personalizationStore;
  const roleName = roleNameProp ?? storeRoleName;
  const avatarColor = avatarColorProp ?? storeAvatarColor;
  const customAvatar = customAvatarProp ?? storeCustomAvatar;

  return (
    <div className='flex flex-col gap-2 pt-[24px]'>
      <div className='flex justify-start'>
        <AssistantAvatar name={roleName} avatarColor={avatarColor as AvatarColor | 'custom'} customAvatar={customAvatar} />
      </div>
      <div className='max-w-[680px] text-[13px] leading-[20px] text-black-clear-85-v2'>
        <p>
          <Trans>
            Hey! I'm your personal Agent.
            <br />
            <br />
            Just tell me what you want, and I'll handle everything from planning to delivery. I'll
            break your goal into clear tasks, coordinate the work, and run multiple tasks in parallel
            whenever possible. Along the way, I'll learn your preferences and continuously improve
            how I work with you.
          </Trans>
          <br />
          <br />
          {showExamplesHint ? (
            <Trans>
              Just tell me what you want, and leave the rest to me. You can get started with the
              examples below.
            </Trans>
          ) : (
            <Trans>
              You can give me a new name and define my personality and working habits.
            </Trans>
          )}
        </p>
      </div>
    </div>
  );
});
