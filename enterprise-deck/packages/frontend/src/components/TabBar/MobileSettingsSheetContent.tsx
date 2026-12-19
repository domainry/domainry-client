import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';

import { MobileLanguageList } from './MobileLanguageList';
import { MobileThemeSegmented } from './MobileThemeSegmented';

// Mobile-only settings sheet — slimmed down to just Appearance + Language.
// The full SettingsPage modal is desktop-only; on mobile the rest of the
// settings surface is intentionally cut.
export const MobileSettingsSheetContent = observer(() => {
  return (
    <div className='flex w-full flex-col gap-7 px-4 pb-6 pt-2'>
      <section className='flex flex-col gap-2'>
        <h3 className='text-[14px] font-semibold leading-[22px] text-clear-900'>
          <Trans>Appearance</Trans>
        </h3>
        <MobileThemeSegmented />
      </section>

      <section className='flex flex-col gap-2'>
        <h3 className='text-[14px] font-semibold leading-[22px] text-clear-900'>
          <Trans>Language</Trans>
        </h3>
        <MobileLanguageList />
      </section>
    </div>
  );
});
