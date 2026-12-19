import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ClosureIcon } from '@verdent/design/icons';
import { Button, Tooltip } from '@verdent/design/v2';
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import inviteFriendsGift from '@/assets/invite-friends-gift.png';

import './InviteFriendsCard.css';
import { InviteFriendsGift } from './InviteFriendsGift';

const DISMISS_ANIMATION_DURATION_MS = 250;
const SUCCESSFUL_DISPLAY_DURATION_MS = 3_000;
const SUMMARY_MAX_LINES = 3;
const TITLE_MAX_LINES = 2;
const TITLE_LINE_HEIGHT_PX = 22;

interface DismissGiftMotion {
  top: number;
  left: number;
  width: number;
  height: number;
  deltaX: number;
  deltaY: number;
}

type DismissGiftStyle = CSSProperties & {
  '--invite-friends-gift-x-20': string;
  '--invite-friends-gift-y-20': string;
  '--invite-friends-gift-x-80': string;
  '--invite-friends-gift-y-80': string;
  '--invite-friends-gift-x-end': string;
  '--invite-friends-gift-y-end': string;
};

export interface InviteFriendsCardProps {
  visible: boolean;
  isSidebarVisible: boolean;
  isGiftPlaybackReady: boolean;
  variant: 'first-touch' | 'low-credit';
  copy?: {
    title?: ReactNode;
    subtitle?: ReactNode;
    description?: ReactNode;
    buttonLabel?: ReactNode;
    closeTip?: ReactNode;
  };
  onDisplay: () => void;
  onViewDetails: () => void;
  onClose: () => void;
  onCloseComplete: () => void;
}

export function InviteFriendsCard({ visible, ...props }: InviteFriendsCardProps) {
  return visible ? <InviteFriendsCardContent {...props} /> : null;
}

function InviteFriendsCardContent({
  isSidebarVisible,
  isGiftPlaybackReady,
  variant,
  copy,
  onDisplay,
  onViewDetails,
  onClose,
  onCloseComplete,
}: Omit<InviteFriendsCardProps, 'visible'>) {
  const { i18n } = useLingui();
  const [isDismissing, setIsDismissing] = useState(false);
  const [dismissGiftMotion, setDismissGiftMotion] = useState<DismissGiftMotion | null>(null);
  const [compactTitleLines, setCompactTitleLines] = useState(1);
  const dismissTimerRef = useRef<number | null>(null);
  const displayTimerRef = useRef<number | null>(null);
  const displayedRef = useRef(false);
  const onDisplayRef = useRef(onDisplay);
  const giftRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLParagraphElement>(null);
  onDisplayRef.current = onDisplay;

  useLayoutEffect(() => {
    const titleElement = titleRef.current;
    if (!titleElement) return;

    const updateCompactTitleLines = () => {
      const measuredLines = Math.ceil(titleElement.scrollHeight / TITLE_LINE_HEIGHT_PX);
      setCompactTitleLines(Math.min(TITLE_MAX_LINES, Math.max(1, measuredLines)));
    };

    updateCompactTitleLines();
    if (typeof ResizeObserver === 'undefined') return;

    const resizeObserver = new ResizeObserver(updateCompactTitleLines);
    resizeObserver.observe(titleElement);
    return () => resizeObserver.disconnect();
  }, [copy?.title, i18n.locale, variant]);

  useEffect(() => {
    const clearDisplayTimer = () => {
      if (displayTimerRef.current === null) return;
      window.clearTimeout(displayTimerRef.current);
      displayTimerRef.current = null;
    };
    const updateDisplayTimer = () => {
      if (
        isSidebarVisible &&
        document.visibilityState === 'visible' &&
        !displayedRef.current &&
        dismissTimerRef.current === null
      ) {
        if (displayTimerRef.current !== null) return;
        displayTimerRef.current = window.setTimeout(() => {
          displayTimerRef.current = null;
          displayedRef.current = true;
          onDisplayRef.current();
        }, SUCCESSFUL_DISPLAY_DURATION_MS);
        return;
      }
      clearDisplayTimer();
    };
    updateDisplayTimer();
    document.addEventListener('visibilitychange', updateDisplayTimer);
    return () => {
      document.removeEventListener('visibilitychange', updateDisplayTimer);
      clearDisplayTimer();
    };
  }, [isSidebarVisible]);

  useEffect(
    () => () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    },
    [],
  );

  const handleDismiss = () => {
    if (dismissTimerRef.current !== null) return;
    if (displayTimerRef.current !== null) {
      window.clearTimeout(displayTimerRef.current);
      displayTimerRef.current = null;
    }

    const giftRect = giftRef.current?.getBoundingClientRect();
    const avatarRect = document
      .querySelector<HTMLElement>('.sidebar-footer__avatar')
      ?.getBoundingClientRect();

    if (giftRect && avatarRect) {
      setDismissGiftMotion({
        top: giftRect.top,
        left: giftRect.left,
        width: giftRect.width,
        height: giftRect.height,
        deltaX: avatarRect.left + avatarRect.width / 2 - (giftRect.left + giftRect.width / 2),
        deltaY: avatarRect.top + avatarRect.height / 2 - (giftRect.top + giftRect.height / 2),
      });
    }

    setIsDismissing(true);
    dismissTimerRef.current = window.setTimeout(() => {
      onCloseComplete();
    }, DISMISS_ANIMATION_DURATION_MS);
    onClose();
  };

  const dismissGiftStyle: DismissGiftStyle | undefined = dismissGiftMotion
    ? {
        top: dismissGiftMotion.top,
        left: dismissGiftMotion.left,
        width: dismissGiftMotion.width,
        height: dismissGiftMotion.height,
        '--invite-friends-gift-x-20': `${dismissGiftMotion.deltaX * 0.05}px`,
        '--invite-friends-gift-y-20': `${dismissGiftMotion.deltaY * 0.05}px`,
        '--invite-friends-gift-x-80': `${dismissGiftMotion.deltaX * 0.75}px`,
        '--invite-friends-gift-y-80': `${dismissGiftMotion.deltaY * 0.75}px`,
        '--invite-friends-gift-x-end': `${dismissGiftMotion.deltaX}px`,
        '--invite-friends-gift-y-end': `${dismissGiftMotion.deltaY}px`,
      }
    : undefined;

  return (
    <div
      className={`invite-friends-card-slot ${isDismissing ? 'invite-friends-card-slot--dismissing' : ''}`}
    >
      <section
        className={`invite-friends-card ${isSidebarVisible ? 'invite-friends-card--entering' : ''}`}
        aria-label={t`Invite friends`}
      >
        <div className='invite-friends-card__surface'>
          <div className='invite-friends-card__summary'>
            <div className='invite-friends-card__summary-copy'>
              <p
                ref={titleRef}
                className='invite-friends-card__title text-[13px] font-medium leading-[22px]'
              >
                {copy?.title ??
                  (variant === 'low-credit' ? (
                    <Trans>Low on credits?</Trans>
                  ) : (
                    <Trans>Invite friends</Trans>
                  ))}
              </p>
              <p
                className={`invite-friends-card__subtitle invite-friends-card__subtitle--${SUMMARY_MAX_LINES - compactTitleLines}-lines text-[11px] leading-[16px]`}
              >
                {copy?.subtitle ?? <Trans>Earn up to 900 credits per referral</Trans>}
              </p>
            </div>
            <InviteFriendsGift
              containerRef={giftRef}
              isPlaybackEnabled={isGiftPlaybackReady && isSidebarVisible && !isDismissing}
            />
          </div>

          <div className='invite-friends-card__details'>
            <p className='break-words text-[11px] leading-[16px] text-black-clear-55-v2'>
              {copy?.description ?? (
                <Trans>
                  Earn credits when friends subscribe through your link. You can earn up to
                  2,000 credits per month, and they'll get 40% off their first month.
                </Trans>
              )}
            </p>
            <Button className='w-full text-[12px]' size={28} variant='brand' onPress={onViewDetails}>
              {copy?.buttonLabel ?? <Trans>Get referral link</Trans>}
            </Button>
          </div>

          <Tooltip
            placement='top'
            triggerClassName='invite-friends-card__close-trigger'
            classNames={{ base: 'pointer-events-none w-max' }}
            content={
              <span>
                {copy?.closeTip ?? (
                  <Trans>
                    Find it anytime in your <strong>Personal Center</strong>.
                  </Trans>
                )}
              </span>
            }
          >
            <button
              type='button'
              className='invite-friends-card__close'
              onClick={handleDismiss}
              aria-label={t`Close invite friends card`}
            >
              <ClosureIcon size={14} />
            </button>
          </Tooltip>
        </div>
      </section>
      {isDismissing && dismissGiftStyle ? (
        <img
          src={inviteFriendsGift}
          alt=''
          aria-hidden='true'
          className='invite-friends-card__dismiss-gift'
          draggable={false}
          style={dismissGiftStyle}
        />
      ) : null}
    </div>
  );
}
