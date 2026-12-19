import { Trans } from '@lingui/react/macro';
import {
  animate,
  type MotionValue,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion';
import { useEffect } from 'react';

import managerIdentityCardDark from '@/assets/images/manager-card/managerIdentityCardDark.png';
import managerIdentityCardLight from '@/assets/images/manager-card/managerIdentityCardLight.png';
import managerLanyardHardwareDark from '@/assets/images/manager-card/managerLanyardHardwareDark.png';
import managerLanyardHardwareLight from '@/assets/images/manager-card/managerLanyardHardwareLight.png';
import { Motion } from '@/components/Motion/Motion';
import {
  PresetAvatar,
  type PresetAvatarKey,
} from '@/components/SettingsPage/PresetAvatar';
import { useAnimationEnabled } from '@/contexts/AnimationContext';

interface ManagerCardPreviewProps {
  avatarColor: PresetAvatarKey | 'custom';
  customAvatar: string;
  description: string;
  roleName: string;
}

interface LanyardStrapProps {
  dragX: MotionValue<number>;
  dragY: MotionValue<number>;
  interactive: boolean;
}

const LANYARD_BASE_LENGTH = 56;
const LANYARD_INITIAL_SWAY_ANGLE = 11;
const LANYARD_MIN_VERTICAL_DISTANCE = 4;
const LANYARD_TOP_OVERSCAN = 40;
const LANYARD_PENDULUM_GRAVITY = 23;
const LANYARD_PENDULUM_DAMPING = 2.35;
const LANYARD_SETTLE_DURATION_MS = 2400;

function startLanyardSway(
  swayAngle: MotionValue<number>,
  onSettled: () => void,
) {
  let cancelled = false;
  let animationFrame: number | null = null;
  let angle = (LANYARD_INITIAL_SWAY_ANGLE * Math.PI) / 180;
  let angularVelocity = 0;
  const startedAt = performance.now();
  let previousFrameAt = startedAt;

  const simulateSway = (now: number) => {
    if (cancelled) return;

    const elapsed = (now - startedAt) / 1000;
    const delta = Math.min((now - previousFrameAt) / 1000, 1 / 30);
    previousFrameAt = now;

    const angularAcceleration =
      -LANYARD_PENDULUM_GRAVITY * Math.sin(angle) -
      LANYARD_PENDULUM_DAMPING * angularVelocity;
    angularVelocity += angularAcceleration * delta;
    angle += angularVelocity * delta;
    swayAngle.set((angle * 180) / Math.PI);

    const settled =
      elapsed * 1000 >= LANYARD_SETTLE_DURATION_MS ||
      (elapsed > 1.5 &&
        Math.abs(angle) < 0.002 &&
        Math.abs(angularVelocity) < 0.02);

    if (settled) {
      swayAngle.set(0);
      onSettled();
      return;
    }

    animationFrame = window.requestAnimationFrame(simulateSway);
  };

  animationFrame = window.requestAnimationFrame(simulateSway);

  return () => {
    cancelled = true;
    if (animationFrame !== null) window.cancelAnimationFrame(animationFrame);
    swayAngle.stop();
  };
}

function LanyardStrap({
  dragX,
  dragY,
  interactive,
}: LanyardStrapProps) {
  const strapOriginX = useTransform(() => {
    const x = dragX.get();
    const verticalDistance = Math.max(
      LANYARD_MIN_VERTICAL_DISTANCE,
      LANYARD_BASE_LENGTH + dragY.get(),
    );
    return (-x * LANYARD_TOP_OVERSCAN) / verticalDistance;
  });
  const strapHeight = useTransform(() => {
    const x = dragX.get();
    const verticalDistance = Math.max(
      LANYARD_MIN_VERTICAL_DISTANCE,
      LANYARD_BASE_LENGTH + dragY.get(),
    );
    const originX = (-x * LANYARD_TOP_OVERSCAN) / verticalDistance;
    return Math.hypot(x - originX, verticalDistance + LANYARD_TOP_OVERSCAN);
  });
  const strapRotation = useTransform(() => {
    const x = dragX.get();
    const verticalDistance = Math.max(
      LANYARD_MIN_VERTICAL_DISTANCE,
      LANYARD_BASE_LENGTH + dragY.get(),
    );
    const originX = (-x * LANYARD_TOP_OVERSCAN) / verticalDistance;
    return (
      (-Math.atan2(x - originX, verticalDistance + LANYARD_TOP_OVERSCAN) * 180) /
      Math.PI
    );
  });

  return (
    <div className='pointer-events-none absolute top-0 left-1/2 z-20 h-[520px] w-[720px] -translate-x-1/2 overflow-hidden'>
      <div className='absolute -top-10 left-1/2 -translate-x-1/2'>
        <Motion
          className='w-[22px] origin-top'
          style={
            interactive
              ? { height: strapHeight, rotate: strapRotation, x: strapOriginX }
              : { height: LANYARD_BASE_LENGTH + LANYARD_TOP_OVERSCAN, x: 0 }
          }
        >
          <div className='h-full w-full origin-top'>
            <svg
              aria-hidden='true'
              className='block h-full w-full dark:hidden'
              viewBox='0 0 22 52'
              preserveAspectRatio='none'
            >
              <defs>
                <linearGradient id='manager-strap-light' x1='0' x2='1'>
                  <stop offset='0' stopColor='#171717' />
                  <stop offset='0.5' stopColor='#353535' />
                  <stop offset='1' stopColor='#141414' />
                </linearGradient>
              </defs>
              <rect
                x='3'
                y='-2'
                width='16'
                height='56'
                rx='4'
                fill='url(#manager-strap-light)'
              />
            </svg>
            <svg
              aria-hidden='true'
              className='hidden h-full w-full dark:block'
              viewBox='0 0 22 52'
              preserveAspectRatio='none'
            >
              <defs>
                <linearGradient id='manager-strap-dark' x1='0' x2='1'>
                  <stop offset='0' stopColor='#353638' />
                  <stop offset='0.5' stopColor='#414244' />
                  <stop offset='1' stopColor='#353638' />
                </linearGradient>
              </defs>
              <rect
                x='3'
                y='-2'
                width='16'
                height='56'
                rx='4'
                fill='url(#manager-strap-dark)'
              />
            </svg>
          </div>
        </Motion>
      </div>
    </div>
  );
}

export function ManagerCardPreview({
  avatarColor,
  customAvatar,
  description,
  roleName,
}: ManagerCardPreviewProps) {
  const reduceMotion = useReducedMotion();
  const animationEnabled = useAnimationEnabled();
  const motionDisabled = Boolean(reduceMotion || !animationEnabled);
  const interactive = !motionDisabled;
  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);
  const swayAngle = useMotionValue(motionDisabled ? 0 : LANYARD_INITIAL_SWAY_ANGLE);
  const dragRotation = useTransform(dragX, [-88, 0, 88], [-14, 0, 14]);

  useEffect(() => {
    if (motionDisabled) {
      dragY.set(0);
      swayAngle.set(0);
      return;
    }

    dragX.set(0);
    dragY.set(0);
    swayAngle.set(LANYARD_INITIAL_SWAY_ANGLE);

    return startLanyardSway(swayAngle, () => undefined);
  }, [dragX, dragY, motionDisabled, swayAngle]);

  return (
    <div className='preview-card relative z-30 w-[232px] shrink-0 flex-col items-center overflow-visible'>
      <Motion
        className='relative z-20 w-[232px] pt-10'
        style={{ rotate: swayAngle, transformOrigin: '50% 0px' }}
      >
        <LanyardStrap
          dragX={dragX}
          dragY={dragY}
          interactive={interactive}
        />
        <Motion
          className='relative z-10 w-[232px] cursor-grab touch-none pt-10 active:cursor-grabbing'
          drag={interactive}
          dragConstraints={{ top: -32, right: 88, bottom: 104, left: -88 }}
          dragElastic={0.14}
          dragMomentum={false}
          onDragStart={() => {
            swayAngle.stop();
            dragX.stop();
            dragY.stop();
          }}
          onDragEnd={(_, info) => {
            animate(dragX, 0, {
              type: 'spring',
              stiffness: 45,
              damping: 6.5,
              mass: 0.95,
              velocity: Math.max(-800, Math.min(800, info.velocity.x)),
            });
            animate(dragY, 0, {
              type: 'spring',
              stiffness: 90,
              damping: 14,
              mass: 0.95,
              velocity: Math.max(-650, Math.min(650, info.velocity.y)),
            });
            animate(swayAngle, 0, {
              type: 'spring',
              stiffness: 65,
              damping: 9,
              mass: 0.9,
            });
          }}
          style={
            interactive
              ? {
                  x: dragX,
                  y: dragY,
                  rotate: dragRotation,
                  transformOrigin: '50% 14px',
                }
              : undefined
          }
        >
          <img
            src={managerLanyardHardwareLight}
            alt=''
            className='pointer-events-none absolute top-0 left-1/2 z-20 h-[72px] w-[60px] -translate-x-1/2 object-contain dark:hidden'
          />
          <img
            src={managerLanyardHardwareDark}
            alt=''
            className='pointer-events-none absolute top-[11px] left-1/2 z-20 hidden h-[50px] w-[33px] -translate-x-1/2 object-contain dark:block'
          />
          <img
            src={managerIdentityCardLight}
            alt='card background'
            className='block w-[232px] dark:hidden'
          />
          <img
            src={managerIdentityCardDark}
            alt='card background'
            className='hidden w-[232px] dark:block'
          />
          <div className='absolute inset-x-0 top-[84px] flex flex-col px-6 pb-6 pl-7'>
            <div className='flex flex-col items-start gap-1'>
              <div className='ml-[2px] size-10'>
                {avatarColor === 'custom' && customAvatar ? (
                  <img
                    src={customAvatar}
                    alt='avatar'
                    className='size-10 rounded-full object-cover'
                  />
                ) : (
                  <PresetAvatar avatar={avatarColor as PresetAvatarKey} size={40} />
                )}
              </div>
              <div className='flex w-full min-w-0 flex-col gap-1 pt-2'>
                <span className='truncate text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
                  {roleName || 'Manager'}
                </span>
                <span className='line-clamp-3 break-words text-[12px] leading-[18px] text-black-clear-45-v2'>
                  {description}
                </span>
              </div>
            </div>
            <div className='my-3 h-px border-black-clear-10-v2 border-t border-dashed' />
            <span className='text-[12px] leading-[18px] text-black-clear-25-v2'>
              <Trans>Verdent Manager</Trans>
            </span>
          </div>
        </Motion>
      </Motion>
    </div>
  );
}
