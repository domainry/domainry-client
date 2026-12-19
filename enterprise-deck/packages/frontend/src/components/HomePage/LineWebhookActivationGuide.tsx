import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Button, LoadingLottie } from '@verdent/design/v2';

import lineWebhookRedeliveryImg from '../../assets/guide-steps/line-webhook-redelivery.png';
import { ipcService } from '../../services/IPCService';
import { GuideOpenButton } from '../GuideOpenButton';
import { LINE_BRAND_COLOR } from './LineColorIcon';
import { LineGuideScreenshot } from './LineGuideScreenshot';

interface LineWebhookActivationGuideProps {
  error: string | null;
  loading: boolean;
  onBack: () => void;
  onDone: () => void;
  theme: 'light' | 'dark';
}

export function LineWebhookActivationGuide({
  error,
  loading,
  onBack,
  onDone,
  theme,
}: LineWebhookActivationGuideProps) {
  useLingui();
  return (
    <div className='rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 px-5 py-[22px] dark:border-white/[0.06]'>
      <div className='flex flex-col gap-5 text-[14px] leading-[150%] text-black-clear-85-v2'>
        <div className='flex flex-col gap-4'>
          <div className='flex flex-col gap-2'>
            <p className='font-semibold'>
              <Trans>Enable webhooks and redelivery</Trans>
            </p>
            <p>
              <Trans>
                In LINE Developers Console, open <b>Messaging API → Webhook settings</b> and enable
                both <b>Use webhook</b> and <b>Webhook redelivery</b>.
              </Trans>
              <LineGuideScreenshot
                src={lineWebhookRedeliveryImg}
                name={t`LINE webhooks and redelivery`}
              />
            </p>
            <GuideOpenButton
              label={t`Open LINE Developers Console`}
              color={LINE_BRAND_COLOR}
              onPress={() => ipcService.file.openExternal('https://developers.line.biz/console/')}
            />
          </div>

          <div className='border-t border-black-clear-4-v2' />

          <div className='flex flex-col gap-2'>
            <p className='font-semibold'>
              <Trans>Allow your bot to join group chats</Trans>
            </p>
            <p>
              <Trans>
                In <b>Messaging API settings</b>, turn on <b>Allow bot to join group chats</b>.
              </Trans>
            </p>
            <p className='text-black-clear-55-v2'>
              <Trans>
                LINE disables this setting by default. Only one LINE Official Account can join each
                group or multi-person chat.
              </Trans>
            </p>
          </div>
        </div>

        {error ? <p className='text-status-error-error-v2'>{error}</p> : null}

        <div className='flex items-center justify-end gap-2'>
          <Button
            variant='secondary'
            size='md'
            onPress={onBack}
            isDisabled={loading}
          >
            <Trans>Back</Trans>
          </Button>
          <Button
            variant='primary'
            size='md'
            onPress={onDone}
            isLoading={loading}
            spinner={
              <LoadingLottie theme={theme === 'dark' ? 'light' : 'dark'} className='h-4 w-4' />
            }
          >
            <Trans>I enabled all settings — Continue</Trans>
          </Button>
        </div>
      </div>
    </div>
  );
}
