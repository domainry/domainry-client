/**
 * Shared surface contract for dropdowns and popovers rendered inside extension tabs.
 * Keep these values aligned with `.popover-dropdown` in the desktop frontend.
 */
export const EXTENSION_OVERLAY_SURFACE_CLASS_NAME =
  'border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 rounded-[12px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]';

export const EXTENSION_MENU_OVERLAY_CLASS_NAME = `${EXTENSION_OVERLAY_SURFACE_CLASS_NAME} flex max-h-[380px] flex-col items-stretch justify-start gap-[2px] overflow-y-auto overscroll-contain p-[6px]`;

export const EXTENSION_MENU_ITEM_CLASS_NAME =
  'h-[30px] w-full rounded-[8px] px-[6px] py-[3px] text-[12px] font-normal leading-[18px] text-black-clear-85-v2 data-[hover=true]:!bg-black-clear-4-v2 data-[selected=true]:!bg-black-clear-4-v2';

export const EXTENSION_CUSTOM_MENU_ITEM_CLASS_NAME =
  'flex h-[30px] w-full items-center rounded-[8px] px-[6px] py-[3px] text-left text-[12px] font-normal leading-[18px] text-black-clear-85-v2 transition-colors hover:bg-black-clear-4-v2 focus:bg-black-clear-4-v2';
