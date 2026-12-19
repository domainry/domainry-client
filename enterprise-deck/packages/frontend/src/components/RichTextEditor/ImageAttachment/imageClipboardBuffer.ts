import { nanoid } from 'nanoid';

// The OS clipboard can only carry a single image representation, which makes
// it impossible to round-trip a message that contains multiple images through
// the native clipboard alone. To support multi-image copy/paste within the
// app we keep the actual File objects in this module-level buffer and embed a
// matching token inside the copied text/html (as a data attribute). On paste
// we read the token back and, when it matches, restore every buffered image
// instead of just the single image the OS clipboard kept.
//
// We embed the token in text/html rather than using a Web Custom Format
// (`web ...`) because custom formats are unreliable: the format type name can
// differ between the async write API and the synchronous paste event, and
// combining a custom format with an image blob can make the whole write throw.
// A data attribute on a wrapper element survives the clipboard sanitizer and
// is ignored by other apps, so it round-trips cleanly inside our editor.

const TOKEN_ATTR = 'data-verdent-image-token';

interface ImageClipboardEntry {
  token: string;
  files: File[];
}

let currentEntry: ImageClipboardEntry | null = null;

/**
 * Store the given image files in the in-app buffer and return a token that
 * should be embedded into the copied text/html via `wrapHtmlWithImageToken`.
 */
export function setImageClipboardBuffer(files: File[]): string {
  const token = nanoid();
  currentEntry = { token, files: [...files] };
  return token;
}

/**
 * Wrap the editor HTML so the buffer token rides along inside text/html. The
 * wrapper element is invisible to other apps but lets our paste handler detect
 * an in-app multi-image copy.
 */
export function wrapHtmlWithImageToken(html: string, token: string): string {
  return `<div ${TOKEN_ATTR}="${token}">${html}</div>`;
}

/**
 * Extract the buffer token previously embedded by `wrapHtmlWithImageToken`.
 * Returns an empty string when the HTML carries no token.
 */
export function extractImageTokenFromHtml(html: string): string {
  if (!html) return '';
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const el = doc.querySelector(`[${TOKEN_ATTR}]`);
    return el?.getAttribute(TOKEN_ATTR) ?? '';
  } catch {
    return '';
  }
}

/**
 * Return the inner HTML wrapped by `wrapHtmlWithImageToken`, i.e. the original
 * editor HTML without the token-carrying wrapper element. Falls back to the
 * full HTML when no wrapper is found. This lets the paste handler re-parse the
 * structured content (mentions / commands) through the editor schema instead
 * of degrading it to plain text.
 */
export function stripImageTokenWrapper(html: string): string {
  if (!html) return '';
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const el = doc.querySelector(`[${TOKEN_ATTR}]`);
    if (el) return el.innerHTML;
    return doc.body?.innerHTML ?? html;
  } catch {
    return html;
  }
}

/**
 * Resolve the buffered image files for the given token. Returns null when the
 * token does not match the latest copy (e.g. the user copied images elsewhere
 * after our copy action), preventing stale images from being injected.
 */
export function takeImageClipboardBuffer(token: string): File[] | null {
  if (!currentEntry || currentEntry.token !== token) {
    return null;
  }
  return [...currentEntry.files];
}
