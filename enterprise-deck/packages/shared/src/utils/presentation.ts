export const PRESENTATION_PREVIEW_EXTENSIONS = ['pptx', 'pptm', 'ppsx'] as const;

export const PRESENTATION_LEGACY_EXTENSIONS = ['ppt', 'pps'] as const;

export const PRESENTATION_OTHER_EXTENSIONS = ['ppsm', 'pot', 'potx', 'potm'] as const;

export const PRESENTATION_EXTENSIONS = [
  ...PRESENTATION_PREVIEW_EXTENSIONS,
  ...PRESENTATION_LEGACY_EXTENSIONS,
  ...PRESENTATION_OTHER_EXTENSIONS,
] as const;

const PRESENTATION_PREVIEW_EXTENSION_SET = new Set<string>(PRESENTATION_PREVIEW_EXTENSIONS);
const PRESENTATION_EXTENSION_SET = new Set<string>(PRESENTATION_EXTENSIONS);

function getLowercaseExtension(filePath: string): string {
  const normalizedPath = filePath.split(/[?#]/, 1)[0] ?? filePath;
  const dotIndex = normalizedPath.lastIndexOf('.');
  return dotIndex >= 0 ? normalizedPath.slice(dotIndex + 1).toLowerCase() : '';
}

export function isPresentationPreviewExtension(extension: string): boolean {
  return PRESENTATION_PREVIEW_EXTENSION_SET.has(extension.replace(/^\./, '').toLowerCase());
}

export function isPresentationExtension(extension: string): boolean {
  return PRESENTATION_EXTENSION_SET.has(extension.replace(/^\./, '').toLowerCase());
}

export function isPresentationPreviewFilePath(filePath: string): boolean {
  return isPresentationPreviewExtension(getLowercaseExtension(filePath));
}

export function isPresentationFilePath(filePath: string): boolean {
  return isPresentationExtension(getLowercaseExtension(filePath));
}