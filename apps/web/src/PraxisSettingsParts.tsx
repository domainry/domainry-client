import type { ComponentProps } from 'react';
import { SettingsRow as Row } from '@/settings/SettingsPageParts';

export * from '@/settings/SettingsPageParts';

export function SettingsRow(props: ComponentProps<typeof Row>) {
  if (props.searchId !== 'settings.zcodeInteractionBehavior') return <Row {...props} />;
  return <Row {...props}
    description="回复生成期间发送的消息会加入队列，当前回复完成后按顺序发送。"
    control={<span className="text-ui-base text-foreground-subtle">队列</span>}
  />;
}
