import type { Meta, StoryObj } from '@storybook/react';
import { ImageGallery } from '../src/v2';

const SAMPLE_IMAGES = [
  { url: 'https://picsum.photos/seed/wide1/1200/400', label: 'Banner Wide' },
  { url: 'https://picsum.photos/seed/tall1/400/900', label: 'Portrait Tall' },
  { url: 'https://picsum.photos/seed/sq1/600/600', label: 'Square' },
  { url: 'https://picsum.photos/seed/ultra/1600/500', label: 'Ultra Wide' },
  { url: 'https://picsum.photos/seed/vert2/500/1000', label: 'Vertical' },
  { url: 'https://picsum.photos/seed/land1/1000/700', label: 'Landscape' },
  { url: 'https://picsum.photos/seed/wide2/1400/450', label: 'Panorama' },
  { url: 'https://picsum.photos/seed/tall2/350/800', label: 'Tower' },
  { url: 'https://picsum.photos/seed/sq2/500/500', label: 'Avatar' },
  { url: 'https://picsum.photos/seed/land2/900/600', label: 'Scene' },
  { url: 'https://picsum.photos/seed/vert3/450/1100', label: 'Poster' },
  { url: 'https://picsum.photos/seed/wide3/1300/380', label: 'Header' },
];

const meta: Meta<typeof ImageGallery> = {
  title: 'v2/ImageGallery',
  component: ImageGallery,
  argTypes: {
    minHeight: { control: 'number' },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 568, padding: 12, border: '1px dashed #ccc', borderRadius: 6, resize: 'horizontal', overflow: 'auto' }}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ImageGallery>;

export const Default: Story = {
  args: {
    images: SAMPLE_IMAGES,
  },
};

export const SingleImage: Story = {
  args: {
    images: [SAMPLE_IMAGES[0]],
  },
};

export const WithCustomPreview: Story = {
  render: () => (
    <ImageGallery
      images={SAMPLE_IMAGES}
      renderPreview={(item, index) => (
        <div className='relative flex h-full w-full items-center overflow-hidden rounded'>
          <img src={item.url} alt='' className='block w-full rounded' draggable={false} />
          <div className='absolute bottom-2 right-2 flex gap-2'>
            <button
              type='button'
              className='flex h-6 w-6 items-center justify-center rounded bg-black/15 text-white backdrop-blur-sm'
            >
              C
            </button>
            <button
              type='button'
              className='flex h-6 w-6 items-center justify-center rounded bg-black/15 text-white backdrop-blur-sm'
            >
              D
            </button>
          </div>
        </div>
      )}
    />
  ),
};

export const CustomSize: Story = {
  args: {
    images: SAMPLE_IMAGES.slice(0, 3),
    minHeight: 150,
  },
};
