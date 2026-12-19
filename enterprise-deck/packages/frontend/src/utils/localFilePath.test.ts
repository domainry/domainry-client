import { describe, expect, it } from 'vitest';
import { getLocalFilePath } from './localFilePath';

describe('getLocalFilePath', () => {
  it('removes the URL pathname slash before a Windows drive letter', () => {
    expect(getLocalFilePath('verdent-preview:///C:/Users/Verdent/video.mp4')).toBe(
      'C:/Users/Verdent/video.mp4',
    );
    expect(getLocalFilePath('file:///C:/Users/Verdent/video.mp4')).toBe(
      'C:/Users/Verdent/video.mp4',
    );
  });

  it('decodes local paths without changing Unix roots', () => {
    expect(getLocalFilePath('verdent-preview:///Users/Verdent/My%20Video.mp4')).toBe(
      '/Users/Verdent/My Video.mp4',
    );
  });
});
