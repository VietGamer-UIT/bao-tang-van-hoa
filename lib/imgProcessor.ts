export const FALLBACK_IMAGE = "/icon.png";

// Width asked from Google's image CDN when the caller gives none
const DEFAULT_WIDTH = 2400;

export function getDriveId(url: string) {
  if (!url) return null;
  const str = String(url).trim();
  const match =
    str.match(/\/file\/d\/(.+?)\/(view|preview|edit|copy)/) ||
    str.match(/id=(.+?)(&|$)/);
  return match ? match[1] : null;
}

/**
 * Direct URL of the image at its source (Drive -> lh3, iframe -> its src).
 * Use for SEO metadata (Open Graph, JSON-LD) that needs an absolute URL.
 */
export function getSourceImgUrl(content: string, width?: number) {
  if (!content) return FALLBACK_IMAGE;
  let url = String(content).trim();
  if (url.toLowerCase().startsWith("<iframe")) {
    const srcMatch = url.match(/src=["'](.+?)["']/i);
    if (srcMatch) url = srcMatch[1];
    else return FALLBACK_IMAGE;
  }
  const driveId = getDriveId(url);
  if (driveId) {
    const base = `https://lh3.googleusercontent.com/d/${driveId}`;
    return width ? `${base}=w${width}` : base;
  }
  if (url.includes("googleusercontent.com") && width) {
    return `${url}=w${width}`;
  }
  return url;
}

/**
 * URL to display an artifact image, always loaded straight from its source
 * (no server-side proxy, so no Vercel Function CPU):
 * - Google Drive / googleusercontent: Google resizes it to `width` (=w<width>).
 * - Other remote hosts: the original image, as-is.
 */
export function getImgUrl(content: string, width?: number) {
  return getSourceImgUrl(
    content,
    width && Number.isFinite(width) ? Math.round(width) : DEFAULT_WIDTH,
  );
}
