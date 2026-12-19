export const renderHighlightedText = (
  text: string,
  highlights: [number, number][] | undefined,
  className = 'font-[800]',
) => {
  if (!highlights || highlights.length === 0) {
    return text;
  }

  const segments: React.ReactNode[] = [];
  let lastIndex = 0;

  highlights.forEach(([start, end], index) => {
    if (start >= text.length) return;
    if (start > lastIndex) {
      segments.push(text.slice(lastIndex, start));
    }
    segments.push(
      <span key={index} className={className}>
        {text.slice(start, end)}
      </span>,
    );
    lastIndex = end;
  });

  if (lastIndex < text.length) {
    segments.push(text.slice(lastIndex));
  }

  return segments;
};

export const getFilenameHighlights = (
  isDirectory: boolean,
  filepath: string,
  filename: string,
  filepathHighlights: [number, number][] | undefined,
) => {
  if (!filepathHighlights || filepathHighlights.length === 0) {
    return undefined;
  }

  let filenameStart: number;
  let filenameEnd: number;

  if (isDirectory) {
    // For directories, find the last directory name (excluding the trailing /)
    const pathWithoutTrailingSlash = filepath.endsWith('/') ? filepath.slice(0, -1) : filepath;
    filenameStart = pathWithoutTrailingSlash.lastIndexOf('/') + 1;
    filenameEnd = pathWithoutTrailingSlash.length;
  } else {
    // For files, filename is the part after the last /
    filenameStart = filepath.lastIndexOf('/') + 1;
    filenameEnd = filepath.length;
  }

  const actualFilename = isDirectory ? filename.slice(0, -1) : filename;

  const result = filepathHighlights
    .filter(([start, end]) => {
      // Check if highlight overlaps with filename part
      return start < filenameEnd && end > filenameStart;
    })
    .map(([start, end]) => {
      // Convert filepath positions to filename positions
      const relativeStart = Math.max(0, start - filenameStart);
      const relativeEnd = Math.min(actualFilename.length, end - filenameStart);
      return [relativeStart, relativeEnd] as [number, number];
    })
    .filter(([start, end]) => start >= 0 && end > start && start < actualFilename.length);

  return result.length > 0 ? result : undefined;
};
