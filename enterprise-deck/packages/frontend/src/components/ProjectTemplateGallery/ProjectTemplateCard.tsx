import { observer } from 'mobx-react-lite';
import type { ProjectTemplateSummary } from '../../types/projectTemplate';

interface Props {
  template: ProjectTemplateSummary;
  onClick: (template: ProjectTemplateSummary) => void;
}

/**
 * Project template card shown on the manager home page (web mode only).
 *
 * Renders a static cover image (`imageUrl`, with `imageUrlDark` swapped via
 * Tailwind `dark:` selector), title, and description (one-line clamp).
 * Clicking the card asks the gallery to open the preview modal.
 */
export const ProjectTemplateCard = observer(({ template, onClick }: Props) => {
  const hasLight = !!template.imageUrl;
  const hasDark = !!template.imageUrlDark;
  const fallbackDark = hasDark ? template.imageUrlDark : template.imageUrl;
  const title = template.displayTitle ?? template.title;
  const description = template.displayDescription ?? template.description;

  return (
    <button
      type='button'
      onClick={() => onClick(template)}
      className='group flex w-full flex-col gap-[11px] text-left focus:outline-none sm:gap-2'
    >
      <div className='relative aspect-[346/200] w-full overflow-hidden rounded-md bg-black-clear-6-v2'>
        {hasLight && (
          <img
            src={template.imageUrl}
            alt={title}
            loading='lazy'
            className='absolute inset-0 h-full w-full object-cover dark:hidden'
          />
        )}
        {fallbackDark && (
          <img
            src={fallbackDark}
            alt={title}
            loading='lazy'
            className='absolute inset-0 hidden h-full w-full object-cover dark:block'
          />
        )}
      </div>
      <div className='flex flex-col'>
        <div className='line-clamp-1 text-[12px] leading-[18px] text-black-clear-85-v2'>
          {title}
        </div>
        {description && (
          <div className='line-clamp-1 text-[11px] leading-[16px] text-black-clear-55-v2'>
            {description}
          </div>
        )}
      </div>
    </button>
  );
});
