import { Ctx } from '@milkdown/ctx';
import { tableBlockConfig } from '@milkdown/kit/component/table-block';

const increaseIconSvg = `<svg width="14" height="14" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path fill="currentColor" d="M12.5 3a.5.5 0 0 1 .5.5V11h7.5a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5H13v7.5a.5.5 0 0 1-.5.5h-1a.5.5 0 0 1-.5-.5V13H3.5a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5H11V3.5a.5.5 0 0 1 .5-.5z"/></svg>`;
const reduceIconSvg = `<svg width="14" height="14" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path fill="currentColor" d="M20.5 11a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-17a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5z"/></svg>`;
const dragHandleIconSvg = `<svg width="14" height="14" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path fill="currentColor" d="M20.5 17.5a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-17A.5.5 0 0 1 3 19v-1a.5.5 0 0 1 .5-.5zM20.5 11a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-17a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5zM20.5 4.5a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-17A.5.5 0 0 1 3 6V5a.5.5 0 0 1 .5-.5z"/></svg>`;
const leftAlignIconSvg = `<svg width="14" height="14" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path fill="currentColor" d="M15.5 17.5C15.7761 17.5 16 17.7239 16 18V19C16 19.2761 15.7761 19.5 15.5 19.5H3.5C3.22386 19.5 3 19.2761 3 19V18C3 17.7239 3.22386 17.5 3.5 17.5H15.5Z"/><path fill="currentColor" d="M11.5 11C11.7761 11 12 11.2239 12 11.5V12.5C12 12.7761 11.7761 13 11.5 13H3.5C3.22386 13 3 12.7761 3 12.5V11.5C3 11.2239 3.22386 11 3.5 11H11.5Z"/><path fill="currentColor" d="M20.5 4.5C20.7761 4.5 21 4.72386 21 5V6C21 6.27614 20.7761 6.5 20.5 6.5H3.5C3.22386 6.5 3 6.27614 3 6V5C3 4.72386 3.22386 4.5 3.5 4.5H20.5Z"/></svg>`;
const centerAlignIconSvg = `<svg width="14" height="14" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path fill="currentColor" d="M18.5 17.5C18.7761 17.5 19 17.7239 19 18V19C19 19.2761 18.7761 19.5 18.5 19.5H5.5C5.22386 19.5 5 19.2761 5 19V18C5 17.7239 5.22386 17.5 5.5 17.5H18.5Z"/><path fill="currentColor" d="M16 11C16.2761 11 16.5 11.2239 16.5 11.5V12.5C16.5 12.7761 16.2761 13 16 13H8C7.72386 13 7.5 12.7761 7.5 12.5V11.5C7.5 11.2239 7.72386 11 8 11H16Z"/><path fill="currentColor" d="M20.5 4.5C20.7761 4.5 21 4.72386 21 5V6C21 6.27614 20.7761 6.5 20.5 6.5H3.5C3.22386 6.5 3 6.27614 3 6V5C3 4.72386 3.22386 4.5 3.5 4.5H20.5Z"/></svg>`;
const rightAlignIconSvg = `<svg width="14" height="14" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path fill="currentColor" d="M20.5 17.5C20.7761 17.5 21 17.7239 21 18V19C21 19.2761 20.7761 19.5 20.5 19.5H8.5C8.22386 19.5 8 19.2761 8 19V18C8 17.7239 8.22386 17.5 8.5 17.5H20.5Z"/><path fill="currentColor" d="M20.5 11C20.7761 11 21 11.2239 21 11.5V12.5C21 12.7761 20.7761 13 20.5 13H11.5C11.2239 13 11 12.7761 11 12.5V11.5C11 11.2239 11.2239 11 11.5 11H20.5Z"/><path fill="currentColor" d="M20.5 4.5C20.7761 4.5 21 4.72386 21 5V6C21 6.27614 20.7761 6.5 20.5 6.5H3.5C3.22386 6.5 3 6.27614 3 6V5C3 4.72386 3.22386 4.5 3.5 4.5H20.5Z"/></svg>`;

export const tableConfig = (ctx: Ctx) => {
  ctx.update(tableBlockConfig.key, defaultConfig => {
    return {
      ...defaultConfig,
      renderButton: renderType => {
        switch (renderType) {
          case 'add_row':
            return increaseIconSvg;
          case 'add_col':
            return increaseIconSvg;
          case 'delete_row':
            return reduceIconSvg;
          case 'delete_col':
            return reduceIconSvg;
          case 'align_col_left':
            return leftAlignIconSvg;
          case 'align_col_center':
            return centerAlignIconSvg;
          case 'align_col_right':
            return rightAlignIconSvg;
          case 'col_drag_handle':
            return dragHandleIconSvg;
          case 'row_drag_handle':
            return dragHandleIconSvg;
        }
      },
    };
  });
};
