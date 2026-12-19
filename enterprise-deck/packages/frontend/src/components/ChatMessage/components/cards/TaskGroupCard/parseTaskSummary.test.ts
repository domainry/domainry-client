import { describe, expect, it } from 'vitest';

import { extractNotificationImagePaths, parseTaskSummary } from './parseTaskSummary';

describe('parseTaskSummary', () => {
  it('parses structured artifacts from summary JSON', () => {
    const summary = parseTaskSummary(`
<summary>
\`\`\`json
{
  "status": "completed",
  "artifacts": {
    "Websites": ["/tmp/site.html"],
    "Documents": ["/tmp/report.md"],
    "Data": ["/tmp/results.xlsx"],
    "Images": ["/tmp/image.png"],
    "Files": ["/tmp/package.zip"]
  },
  "image_path": []
}
\`\`\`
</summary>
`);

    expect(summary?.artifacts).toEqual({
      Websites: ['/tmp/site.html'],
      Documents: ['/tmp/report.md'],
      Data: ['/tmp/results.xlsx'],
      Images: ['/tmp/image.png'],
      Files: ['/tmp/package.zip'],
    });
  });

  it('extracts image paths from artifacts Images', () => {
    expect(
      extractNotificationImagePaths(`
<summary>
\`\`\`json
{
  "status": "completed",
  "artifacts": {
    "Images": ["/tmp/generated.png"]
  },
  "image_path": []
}
\`\`\`
</summary>
`),
    ).toEqual(['/tmp/generated.png']);
  });

  it('keeps legacy image_path extraction', () => {
    expect(
      extractNotificationImagePaths(`
<summary>
\`\`\`json
{
  "status": "completed",
  "image_path": ["/tmp/legacy.png"]
}
\`\`\`
</summary>
`),
    ).toEqual(['/tmp/legacy.png']);
  });
});
