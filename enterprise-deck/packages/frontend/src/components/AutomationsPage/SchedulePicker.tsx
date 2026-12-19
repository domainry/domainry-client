import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ArrowDownAIcon, CheckIcon } from '@verdent/design/icons';
import { Button } from '@verdent/design/v2';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatSchedule } from './automationFormat';
import type { ScheduleConfig } from './automationTypes';

type ScheduleKind = Exclude<ScheduleConfig['kind'], 'cron'>;
type Weekday = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

function getScheduleKinds(): Array<{ key: ScheduleKind; label: string }> {
  return [
    { key: 'daily', label: t`Daily` },
    { key: 'weekdays', label: t`Weekdays` },
    { key: 'weekly', label: t`Weekly` },
    { key: 'custom', label: t`Custom` },
  ];
}

function getWeekdays(): Array<{ key: Weekday; label: string }> {
  return [
    { key: 'monday', label: t`Monday` },
    { key: 'tuesday', label: t`Tuesday` },
    { key: 'wednesday', label: t`Wednesday` },
    { key: 'thursday', label: t`Thursday` },
    { key: 'friday', label: t`Friday` },
    { key: 'saturday', label: t`Saturday` },
    { key: 'sunday', label: t`Sunday` },
  ];
}



export const SchedulePicker = observer(function SchedulePicker({
  value,
  onChange,
}: {
  value: ScheduleConfig;
  onChange: (value: ScheduleConfig) => void;
}) {
  useLingui();
  const [open, setOpen] = useState(false);
  const [panelRect, setPanelRect] = useState<DOMRect | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const prevValueRef = useRef(value);

  // Local observable — single source of truth while dropdown is open
  const store = useLocalObservable(() => ({
    config: value,
    setConfig(next: ScheduleConfig) {
      this.config = next;
      onChange(next);
    },
  }));

  // Only sync from parent when parent actually changes (e.g. template apply, external reset)
  if (prevValueRef.current !== value) {
    prevValueRef.current = value;
    store.config = value;
  }

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        // Commit pending time input before the dropdown unmounts.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const updateRect = () => setPanelRect(containerRef.current?.getBoundingClientRect() ?? null);
    updateRect();
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);
    return () => {
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [open]);

  return (
    <div ref={containerRef} className='relative'>
      <Button
        size='sm'
        variant='secondary'
        className='!h-[20px] max-w-[160px] min-w-0 gap-[2px] bg-transparent px-0 text-[13px] font-normal leading-[20px] text-black-clear-85-v2 hover:bg-transparent active:bg-transparent'
        endContent={<ArrowDownAIcon size={15} className='shrink-0' />}
        onPress={() => {
          // Commit pending time input before the dropdown unmounts.
          if (open && document.activeElement instanceof HTMLElement) document.activeElement.blur();
          setOpen(!open);
        }}
      >
        <span className='min-w-0 flex-1 truncate'>{formatSchedule(store.config)}</span>
      </Button>
      {open && panelRect && createPortal(
        <ScheduleDropdown anchorRect={panelRect} store={store} />,
        document.body,
      )}
    </div>
  );
});

interface ScheduleStore {
  config: ScheduleConfig;
  setConfig(next: ScheduleConfig): void;
}

const ScheduleDropdown = observer(function ScheduleDropdown({
  anchorRect,
  store,
}: {
  anchorRect: DOMRect;
  store: ScheduleStore;
}) {
  useLingui();
  const [kindSelectOpen, setKindSelectOpen] = useState(false);
  const [weekdaySelectOpen, setWeekdaySelectOpen] = useState(false);

  const value = store.config;
  const isCustom = value.kind === 'custom';
  const panelWidth = isCustom ? 340 : 218;
  const left = Math.min(anchorRect.left, window.innerWidth - panelWidth - 8);
  const top = anchorRect.top - 24;

  const changeKind = (kind: ScheduleKind) => {
    const time = 'time' in value ? value.time : '09:00';
    if (kind === 'daily') store.setConfig({ kind, time });
    else if (kind === 'weekdays') store.setConfig({ kind, time });
    else if (kind === 'weekly') store.setConfig({ kind, weekday: 'monday', time });
    else store.setConfig({ kind: 'custom', text: '' });
    setKindSelectOpen(false);
  };

  const changeWeekday = (weekday: Weekday) => {
    if (value.kind === 'weekly') store.setConfig({ ...value, weekday });
    setWeekdaySelectOpen(false);
  };

  const changeTime = (time: string) => {
    if ('time' in value) store.setConfig({ ...value, time } as ScheduleConfig);
  };

  return (
    <div
      className='fixed z-[100010]'
      style={{ left, top, width: panelWidth, transform: 'translateY(-100%)' }}
      onMouseDown={event => event.stopPropagation()}
    >
      <div className='flex flex-col gap-[4px] rounded-[6px] border border-black-clear-6-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-lg' style={{ width: panelWidth }}>
        <PanelHeader />
        <div className='flex flex-col gap-[2px]'>
          <FormRow
            onClick={() => { setWeekdaySelectOpen(false); setKindSelectOpen(!kindSelectOpen); }}
            selectPanel={kindSelectOpen ? (
              <SelectPanel>
                {getScheduleKinds().map(item => (
                  <SelectItem key={item.key} label={item.label} selected={item.key === value.kind} onClick={() => changeKind(item.key)} />
                ))}
              </SelectPanel>
            ) : undefined}
          >
            <span className='flex-1 truncate text-left text-[12px] leading-[18px] text-black-clear-85-v2'>
              {getScheduleKinds().find(k => k.key === value.kind)?.label ?? value.kind}
            </span>
            <ArrowDownAIcon size={14} className='shrink-0 text-black-clear-45-v2' />
          </FormRow>

          {value.kind === 'weekly' && (
            <FormRow
              onClick={() => { setKindSelectOpen(false); setWeekdaySelectOpen(!weekdaySelectOpen); }}
              selectPanel={weekdaySelectOpen ? (
                <SelectPanel>
                  {getWeekdays().map(item => (
                    <SelectItem key={item.key} label={item.label} selected={item.key === value.weekday} onClick={() => changeWeekday(item.key)} />
                  ))}
                </SelectPanel>
              ) : undefined}
            >
              <span className='flex-1 truncate text-left text-[12px] leading-[18px] text-black-clear-85-v2'>
                {getWeekdays().find(w => w.key === value.weekday)?.label ?? t`Monday`}
              </span>
              <ArrowDownAIcon size={14} className='shrink-0 text-black-clear-45-v2' />
            </FormRow>
          )}

          {(value.kind === 'weekdays' || value.kind === 'daily' || value.kind === 'weekly') && (
            <FormRow>
              <TimeInput value={'time' in value ? value.time : '09:00'} onChange={changeTime} />
            </FormRow>
          )}

          {value.kind === 'custom' && (
            <div className='px-[6px] pb-[6px]'>
              <textarea
                value={value.text}
                onChange={e => store.setConfig({ kind: 'custom', text: e.target.value })}
                placeholder='e.g. Every other Friday at 4:00 PM'
                className='h-[64px] w-full resize-none rounded-[4px] border border-black-clear-6-v2 bg-black-clear-4-v2 px-[8px] py-[7px] text-[12px] leading-[18px] text-black-clear-85-v2 outline-none placeholder:text-black-clear-25-v2'
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

// --- Sub-components ---

function PanelHeader() {
  return (
    <div className='flex h-[24px] items-center px-[6px] py-[4px]'>
      <span className='text-[11px] leading-[16px] text-black-clear-45-v2'>Run time</span>
    </div>
  );
}

function SelectPanel({ children }: { children: React.ReactNode }) {
  return (
    <div className='absolute bottom-full left-0 right-0 z-10 mb-[4px] flex flex-col gap-[2px] rounded-[6px] border border-black-clear-6-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-lg'>
      {children}
    </div>
  );
}

function SelectItem({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type='button'
      className={`flex h-[24px] w-full items-center gap-[4px] rounded-[4px] px-[6px] py-[3px] text-left hover:bg-black-clear-10-v2 ${selected ? 'bg-black-clear-4-v2' : ''}`}
      onClick={onClick}
    >
      <span className='flex-1 truncate text-[12px] leading-[18px] text-black-clear-85-v2'>{label}</span>
      {selected && <CheckIcon size={14} className='shrink-0 text-black-clear-85-v2' />}
    </button>
  );
}

function FormRow({ onClick, selectPanel, children }: { onClick?: () => void; selectPanel?: React.ReactNode; children: React.ReactNode }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <div className='px-[6px] pb-[6px]'>
      <div className='relative'>
        {selectPanel}
        <Tag
          type={onClick ? 'button' : undefined}
          onClick={onClick}
          className='flex h-[32px] w-full items-center gap-[4px] rounded-[4px] border border-black-clear-6-v2 bg-black-clear-4-v2 px-[6px] text-left'
        >
          {children}
        </Tag>
      </div>
    </div>
  );
}

function TimeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [hours, minutes] = (value || '09:00').split(':');
  const hourRef = useRef<HTMLInputElement>(null);
  const minuteRef = useRef<HTMLInputElement>(null);

  const commitHours = (raw: string) => {
    let h = parseInt(raw, 10);
    if (isNaN(h) || h < 0) h = 0;
    if (h > 23) h = 23;
    onChange(`${String(h).padStart(2, '0')}:${minutes}`);
  };

  const commitMinutes = (raw: string) => {
    let m = parseInt(raw, 10);
    if (isNaN(m) || m < 0) m = 0;
    if (m > 59) m = 59;
    onChange(`${hours}:${String(m).padStart(2, '0')}`);
  };

  return (
    <div className='flex flex-1 cursor-text items-center' onClick={() => minuteRef.current?.focus()}>
      <input
        ref={hourRef}
        type='text'
        inputMode='numeric'
        maxLength={2}
        defaultValue={hours}
        key={`h-${hours}`}
        className='w-[20px] bg-transparent text-center text-[12px] leading-[18px] text-black-clear-85-v2 outline-none'
        onBlur={e => commitHours(e.target.value)}
        onClick={e => e.stopPropagation()}
        onKeyDown={e => {
          if (e.key === 'Enter') { commitHours(e.currentTarget.value); minuteRef.current?.focus(); }
          if (e.key === 'ArrowRight' && e.currentTarget.selectionStart === e.currentTarget.value.length) {
            e.preventDefault();
            minuteRef.current?.focus();
            minuteRef.current?.setSelectionRange(0, 0);
          }
        }}
      />
      <span className='text-[12px] leading-[18px] text-black-clear-85-v2'>:</span>
      <input
        ref={minuteRef}
        type='text'
        inputMode='numeric'
        maxLength={2}
        defaultValue={minutes}
        key={`m-${minutes}`}
        className='w-[20px] bg-transparent text-center text-[12px] leading-[18px] text-black-clear-85-v2 outline-none'
        onBlur={e => commitMinutes(e.target.value)}
        onClick={e => e.stopPropagation()}
        onKeyDown={e => {
          if (e.key === 'Enter') commitMinutes(e.currentTarget.value);
          if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart === 0) {
            e.preventDefault();
            hourRef.current?.focus();
            const len = hourRef.current?.value.length ?? 2;
            hourRef.current?.setSelectionRange(len, len);
          }
        }}
      />
    </div>
  );
}
