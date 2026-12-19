export const PROVIDER_SELECT_CLASS_NAMES = {
  base: 'w-full',
  trigger: 'h-8 min-h-8 rounded-[4px] px-2 py-1.5',
  value:
    'font-normal text-[13px] leading-5 text-black-clear-25-v2 group-data-[has-value=true]:text-black-clear-85-v2',
  selectorIcon: 'w-3 h-3 text-black-clear-85-v2',
};

export const PROVIDER_SELECT_LISTBOX_PROPS = {
  classNames: {
    base: 'p-[6px] gap-[4px]',
  },
};

export const PROVIDER_SELECT_POPOVER_PROPS = {
  style: { zIndex: 100002 },
  classNames: {
    content:
      'rounded-[4px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 shadow-[0_4px_10px_0_rgba(0,0,0,0.10)]',
  },
};

export const PROVIDER_SELECT_ITEM_CLASS_NAMES = {
  base: 'rounded-[4px] px-[6px] py-[2px] data-[hover=true]:bg-black-clear-4-v2 data-[selected=true]:bg-black-clear-4-v2 data-[selectable=true]:focus:bg-black-clear-4-v2',
  title: 'font-normal text-[13px] leading-5 text-black-clear-85-v2',
};
