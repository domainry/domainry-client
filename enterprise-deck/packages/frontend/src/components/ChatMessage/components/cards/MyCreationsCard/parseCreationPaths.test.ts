import { describe, expect, it } from 'vitest';

import {
  parseCreationPaths,
  parseCreationPathsFromVisibleText,
  parseFeedCreationPathsFromVisibleText,
  parseFolderPathsFromVisibleText,
} from './parseCreationPaths';

function summary(artifacts: string) {
  return `<summary>\n\`\`\`json\n{"artifacts":${artifacts}}\n\`\`\`\n</summary>`;
}

describe('parseCreationPaths', () => {
  it('keeps supported absolute artifact paths', () => {
    expect(
      parseCreationPaths(
        summary(
          JSON.stringify({
            Websites: ['/tmp/site.html'],
            Documents: ['relative.pdf', '/tmp/report.pdf'],
            Data: ['/tmp/data.csv'],
            Images: ['/tmp/chart.png'],
            Files: ['/tmp/out.zip', '/tmp/folder'],
          }),
        ),
      ),
    ).toEqual([
      { path: '/tmp/site.html', category: 'Websites' },
      { path: '/tmp/report.pdf', category: 'Documents' },
      { path: '/tmp/data.csv', category: 'Data' },
      { path: '/tmp/chart.png', category: 'Images' },
      { path: '/tmp/out.zip', category: 'Files' },
      { path: '/tmp/folder', category: 'Files', isDirectory: true },
    ]);
  });

  it('drops unsupported extensions outside Files', () => {
    expect(parseCreationPaths(summary(JSON.stringify({ Documents: ['/tmp/a.txt'] })))).toEqual([]);
  });

  it('drops unsupported extensions in Files but keeps folder and no-extension paths', () => {
    expect(
      parseCreationPaths(
        summary(JSON.stringify({ Files: ['/tmp/archive.zip', '/tmp/a.txt', '/tmp/folder'] })),
      ),
    ).toEqual([
      { path: '/tmp/archive.zip', category: 'Files' },
      { path: '/tmp/folder', category: 'Files', isDirectory: true },
    ]);
  });

  it('keeps image artifacts for standalone parsing', () => {
    expect(
      parseCreationPaths(
        summary(JSON.stringify({ Images: ['/tmp/chart.png'], Files: ['/tmp/photo.jpg'] })),
      ),
    ).toEqual([
      { path: '/tmp/chart.png', category: 'Images' },
      { path: '/tmp/photo.jpg', category: 'Images' },
    ]);
  });

  it('keeps image paths for standalone visible text parsing', () => {
    expect(
      parseCreationPathsFromVisibleText(
        '第一张图片的绝对路径是 /Users/me/project/random_img_1.png，第二张是 /Users/me/project/random_img_2.png。',
      ),
    ).toEqual([
      { path: '/Users/me/project/random_img_1.png', category: 'Images' },
      { path: '/Users/me/project/random_img_2.png', category: 'Images' },
    ]);
  });

  it('extracts artifact paths from markdown links and images', () => {
    expect(
      parseCreationPathsFromVisibleText(
        [
          '报告：[Report](/Users/me/project/out/report.pdf)',
          '图片：![Chart](/Users/me/project/out/chart.png)',
          '站点：[Site](file:///Users/me/project/out/my%20site.html)',
          '中文报告：[AI时代的CICD调研洞察报告.docx](/workspace/cdcd/AI时代的CICD调研洞察报告.docx)',
        ].join('\n'),
      ),
    ).toEqual([
      { path: '/Users/me/project/out/report.pdf', category: 'Documents' },
      { path: '/Users/me/project/out/chart.png', category: 'Images' },
      { path: '/Users/me/project/out/my site.html', category: 'Websites' },
      { path: '/workspace/cdcd/AI时代的CICD调研洞察报告.docx', category: 'Documents' },
    ]);
  });

  it('does not extract image paths for feed visible text parsing', () => {
    expect(
      parseFeedCreationPathsFromVisibleText(
        '第一张图片的绝对路径是 /Users/me/project/random_img_1.png，第二张是 /Users/me/project/random_img_2.png。',
      ),
    ).toEqual([]);
  });

  it('feed visible text parsing only keeps html/htm artifacts', () => {
    expect(
      parseFeedCreationPathsFromVisibleText(
        [
          'Site: `/tmp/site.html`',
          'Site2: `/tmp/legacy.htm`',
          'Doc: `/tmp/note.pdf`',
          'Data: `/tmp/data.csv`',
          'Zip: `/tmp/bundle.zip`',
        ].join('\n'),
      ),
    ).toEqual([
      { path: '/tmp/site.html', category: 'Websites' },
      { path: '/tmp/legacy.htm', category: 'Websites' },
    ]);
  });

  it('extracts trailing-slash folder paths from visible text', () => {
    expect(
      parseFolderPathsFromVisibleText(
        'Created directory: /Users/zhangtao/.verdent/workspace/base/demos/images/',
      ),
    ).toEqual([
      {
        path: '/Users/zhangtao/.verdent/workspace/base/demos/images/',
        category: 'Files',
        isDirectory: true,
      },
    ]);
  });
});
