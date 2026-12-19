import { describe, expect, it } from 'vitest';

import {
  collectSuccessfulArtifactFilePaths,
  extractArtifactPathsFromBashCommand,
  parseArtifactFileReferencesFromVisibleText,
  parseArtifactFolderReferencesFromVisibleText,
} from './artifactReferences';

describe('artifactReferences', () => {
  it('extracts markdown link targets with non-ascii file names', () => {
    expect(
      parseArtifactFileReferencesFromVisibleText(
        '[AI时代的CICD调研洞察报告.docx](/workspace/cdcd/AI时代的CICD调研洞察报告.docx)',
      ),
    ).toEqual([{ path: '/workspace/cdcd/AI时代的CICD调研洞察报告.docx' }]);
  });

  it('extracts markdown image targets and decodes file urls', () => {
    expect(
      parseArtifactFileReferencesFromVisibleText(
        [
          '报告：[Report](/Users/me/project/out/report.pdf)',
          '图片：![Chart](/Users/me/project/out/chart.png)',
          '站点：[Site](file:///Users/me/project/out/my%20site.html)',
          '共享站点：[Shared site](file://server/share/site.html)',
        ].join('\n'),
      ),
    ).toEqual([
      { path: '/Users/me/project/out/report.pdf' },
      { path: '/Users/me/project/out/chart.png' },
      { path: '/Users/me/project/out/my site.html' },
      { path: '//server/share/site.html' },
    ]);
  });

  it('extracts non-ascii bare absolute paths', () => {
    expect(
      parseArtifactFileReferencesFromVisibleText(
        '报告路径：/workspace/cdcd/AI时代的CICD调研洞察报告.docx。',
      ),
    ).toEqual([{ path: '/workspace/cdcd/AI时代的CICD调研洞察报告.docx' }]);
  });

  it('ignores URI scheme urls while preserving absolute and UNC file paths', () => {
    expect(
      parseArtifactFileReferencesFromVisibleText(
        [
          'canonical_url: https://www.servicenow.com/docs/r/it-service-management/accept-chat-ai-native-itsm.html',
          'legacy_url: http://example.com/legacy.htm',
          'archive_url: ftp://example.com/archive/site.html',
          'repository_url: git+ssh://example.com/repository/site.htm',
          'file_url: file:/tmp/report.pdf',
          '文档：[ServiceNow](https://www.servicenow.com/docs/r/it-service-management/accept-chat-ai-native-itsm.html)',
          '本地站点：/tmp/site.html',
          '网络站点：//server/share/site.html',
        ].join('\n'),
      ),
    ).toEqual([{ path: '/tmp/site.html' }, { path: '//server/share/site.html' }]);
  });

  it('ignores URI scheme folders while preserving absolute and UNC folder paths', () => {
    expect(
      parseArtifactFolderReferencesFromVisibleText(
        [
          'Docs: https://example.com/docs/',
          'Archive: ftp://example.com/archive/',
          'Repository: git+ssh://example.com/repository/',
          'Single-slash file URL: file:/tmp/reports/',
          'File URL: file:///tmp/generated/',
          'Created directory: /Users/zhangtao/.verdent/workspace/base/demos/images/',
          'Network directory: //server/share/images/',
        ].join('\n'),
      ),
    ).toEqual([
      {
        path: '/Users/zhangtao/.verdent/workspace/base/demos/images/',
        isDirectory: true,
      },
      {
        path: '//server/share/images/',
        isDirectory: true,
      },
    ]);
  });

  it('extracts bash output paths and directories', () => {
    expect(
      extractArtifactPathsFromBashCommand(
        'python make_report.py -o /workspace/cdcd/AI时代的CICD调研洞察报告.docx && mkdir /workspace/cdcd/out',
      ),
    ).toEqual([
      { path: '/workspace/cdcd/AI时代的CICD调研洞察报告.docx' },
      { path: '/workspace/cdcd/out', isDirectory: true },
    ]);
  });

  it('collects every website path from successful apply_patch input', () => {
    expect(
      collectSuccessfulArtifactFilePaths(
        [
          {
            type: 'toolCall',
            toolName: 'apply_patch',
            toolStatus: 'success',
            toolInput: {
              input: [
                '*** Begin Patch',
                '*** Add File: index.html',
                '+home',
                '*** Update File: /workspace/app/admin.htm',
                '@@',
                '-old',
                '+new',
                '*** Delete File: removed.html',
                '*** End Patch',
              ].join('\n'),
            },
          },
          {
            type: 'toolCall',
            toolName: 'apply_patch',
            toolStatus: 'success',
            toolInput: { type: 'delete_file', path: '/workspace/app/deleted.html' },
          },
        ],
        '/workspace/app',
      ),
    ).toEqual(['/workspace/app/index.html', '/workspace/app/admin.htm']);
  });
});
