/**
 * Utility functions for handling site photos & Photo Page Board layouts
 * attached to a document revision.
 * Backwards compatible with single URL strings, JSON string arrays, and v2 PhotoBoardData.
 */

export type PhotoPageLayout = 1 | 2 | 3 | 4 | 6;

export interface PhotoBoardItem {
  id: string;
  url: string;
  caption?: string;
}

export interface PhotoBoardPage {
  id: string;
  perPage: PhotoPageLayout;
  items: PhotoBoardItem[];
}

export interface PhotoBoardData {
  pages: PhotoBoardPage[];
}

const VALID_LAYOUTS: PhotoPageLayout[] = [1, 2, 3, 4, 6];

function normalizeLayout(val: unknown): PhotoPageLayout {
  const n = Number(val);
  return (VALID_LAYOUTS as number[]).includes(n) ? (n as PhotoPageLayout) : 2;
}

export function parsePhotoBoard(raw?: string | null): PhotoBoardData {
  if (!raw) return { pages: [] };
  const trimmed = raw.trim();
  if (!trimmed) return { pages: [] };

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && Array.isArray(parsed.pages)) {
        return {
          pages: parsed.pages.map((p: any, pIdx: number) => ({
            id: p?.id || `page_${pIdx + 1}`,
            perPage: normalizeLayout(p?.perPage),
            items: Array.isArray(p?.items)
              ? p.items
                  .filter((it: any) => it && typeof it.url === 'string' && it.url.trim())
                  .map((it: any, iIdx: number) => ({
                    id: it.id || `photo_${pIdx}_${iIdx}`,
                    url: it.url.trim(),
                    caption: typeof it.caption === 'string' ? it.caption : '',
                  }))
              : [],
          })),
        };
      }
    } catch {
      // fall through to legacy parser
    }
  }

  const urls = parseSitePhotos(raw);
  if (urls.length === 0) return { pages: [] };

  const pages: PhotoBoardPage[] = [];
  for (let i = 0; i < urls.length; i += 2) {
    pages.push({
      id: `page_legacy_${Math.floor(i / 2) + 1}`,
      perPage: 2,
      items: urls.slice(i, i + 2).map((url, idx) => ({
        id: `photo_legacy_${i + idx}`,
        url,
        caption: '',
      })),
    });
  }
  return { pages };
}

export function serializePhotoBoard(board: PhotoBoardData): string | null {
  const nonEmptyPages = board.pages
    .map((p) => ({
      ...p,
      items: p.items.filter((it) => it.url && it.url.trim()),
    }))
    .filter((p) => p.items.length > 0);

  if (nonEmptyPages.length === 0) return null;
  return JSON.stringify({ version: 2, pages: nonEmptyPages });
}

export function parseSitePhotos(raw?: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if ((trimmed.startsWith('[') && trimmed.endsWith(']')) || (trimmed.startsWith('{') && trimmed.endsWith('}'))) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => (typeof item === 'string' ? item : item?.url))
          .filter((url): url is string => Boolean(url && typeof url === 'string'));
      }
      if (parsed && Array.isArray(parsed.pages)) {
        return parsed.pages
          .flatMap((p: any) => (Array.isArray(p?.items) ? p.items.map((it: any) => it?.url) : []))
          .filter((url: unknown): url is string => Boolean(url && typeof url === 'string'));
      }
      if (parsed && typeof parsed.url === 'string') {
        return [parsed.url];
      }
    } catch {
      // fallback
    }
  }

  if (trimmed.includes(',')) {
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return [trimmed];
}

export function serializeSitePhotos(photos: string[]): string | null {
  const clean = photos.map((p) => p.trim()).filter(Boolean);
  if (clean.length === 0) return null;
  return JSON.stringify(clean);
}
