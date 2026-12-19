import { AssistantAvatar } from '@/components/ChatMessage/components/MessageList/assistant-message/AssistantAvatar';
import type { AvatarColor } from '@/components/SettingsPage/PresetAvatar';
import { ManagerAnimatedTitle } from './ManagerAnimatedTitle';

interface ManagerSessionBrandingProps {
  visible: boolean;
  roleName: string;
  avatarColor?: AvatarColor | 'custom';
  customAvatar?: string;
}

/**
 * Top branding (logo + slogan) shown above the manager session when the
 * conversation is empty. Collapses with a CSS transition (opacity + max-height
 * + margin) after the first message is sent, so the message list below does
 * not jump.
 */
export function ManagerSessionBranding({
  visible,
  roleName,
  avatarColor,
  customAvatar,
}: ManagerSessionBrandingProps) {
  return (
    <div
      aria-hidden={!visible}
      className={[
        'transition-[max-height,opacity] duration-500 ease-out',
        visible
          ? 'max-h-[136px] overflow-visible opacity-100'
          : 'max-h-0 overflow-hidden opacity-0',
      ].join(' ')}
    >
      <div className='flex flex-col items-center gap-4 text-center'>
        <div className='flex flex-col items-center gap-2'>
          <AssistantAvatar
            avatarColor={avatarColor}
            customAvatar={customAvatar}
            size={48}
            showName={false}
          />
          <p className='text-[16px] font-semibold leading-6 text-black-clear-85-v2'>{roleName}</p>
        </div>
        <ManagerAnimatedTitle />
      </div>
    </div>
  );
}
