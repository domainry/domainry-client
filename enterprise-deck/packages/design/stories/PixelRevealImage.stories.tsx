import type { Meta, StoryObj } from '@storybook/react';
import { useCallback, useEffect, useState } from 'react';
import { PixelRevealImage } from '../src/components/PixelRevealImage';

const SAMPLE_URL = 'https://picsum.photos/seed/pixel-reveal/800/500';

const meta: Meta<typeof PixelRevealImage> = {
  title: 'Components/PixelRevealImage',
  component: PixelRevealImage,
  decorators: [
    (Story) => (
      <div style={{ padding: 24, maxWidth: 600 }}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof PixelRevealImage>;

/** Simulates 3s loading → mosaic reveal → clear image. Click Reload to replay. */
export const Default: Story = {
  render: function DefaultStory() {
    const [loading, setLoading] = useState(true);

    const restart = useCallback(() => {
      setLoading(true);
      const t = setTimeout(() => setLoading(false), 3000);
      return () => clearTimeout(t);
    }, []);

    useEffect(() => {
      return restart();
    }, [restart]);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type='button'
            onClick={() => restart()}
            style={{
              width: 'fit-content',
              padding: '4px 16px',
              borderRadius: 6,
              border: '1px solid #ccc',
              cursor: 'pointer',
              background: '#fff',
            }}
          >
            Reload
          </button>
          <span style={{ fontSize: 13, color: '#888' }}>
            {loading ? 'Loading (3s)...' : 'Done'}
          </span>
        </div>
        <PixelRevealImage src={SAMPLE_URL} loading={loading} />
      </div>
    );
  },
};

/** Custom grainient colors — warm palette. */
export const CustomColors: Story = {
  render: function CustomColorsStory() {
    const [loading, setLoading] = useState(true);

    const restart = useCallback(() => {
      setLoading(true);
      const t = setTimeout(() => setLoading(false), 3000);
      return () => clearTimeout(t);
    }, []);

    useEffect(() => {
      return restart();
    }, [restart]);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type='button'
            onClick={() => restart()}
            style={{
              width: 'fit-content',
              padding: '4px 16px',
              borderRadius: 6,
              border: '1px solid #ccc',
              cursor: 'pointer',
              background: '#fff',
            }}
          >
            Reload
          </button>
          <span style={{ fontSize: 13, color: '#888' }}>
            {loading ? 'Loading (3s)...' : 'Done'}
          </span>
        </div>
        <PixelRevealImage
          src={SAMPLE_URL}
          loading={loading}
          grainient={{
            color1: '#FF9FFC',
            color2: '#5227FF',
            color3: '#B497CF',
            timeSpeed: 0.5,
            warpAmplitude: 50,
          }}
        />
      </div>
    );
  },
};
