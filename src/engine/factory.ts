/**
 * One factory function picks the engine by file extension / MIME type.
 * UI code never imports foliate-js or pdf.js directly.
 */
import type { BookFormat } from '../types';
import type { ReaderEngine } from './types';
import { ensureFoliateView, foliateViewToEngine, type FoliateViewElement } from './foliate';

const MIME_BY_EXT: Record<string, string> = {
  epub: 'application/epub+zip',
  mobi: 'application/x-mobipocket-ebook',
  azw3: 'application/vnd.amazon.ebook',
  azw: 'application/vnd.amazon.ebook',
  fb2: 'application/x-fictionbook+xml',
  cbz: 'application/vnd.comicbook+zip',
  pdf: 'application/pdf',
};

export function extOf(nameOrType: string): string {
  const m = `${nameOrType}`.toLowerCase().match(/\.([a-z0-9]+)(?:\?.*)?$/);
  return m ? m[1] : '';
}

export function formatFromName(name: string, type = ''): BookFormat | null {
  const ext = extOf(name);
  if (ext in MIME_BY_EXT) return ext === 'azw' ? 'azw3' : (ext as BookFormat);
  const t = type.toLowerCase();
  if (t === 'application/pdf') return 'pdf';
  if (t === 'application/epub+zip') return 'epub';
  if (t.includes('mobipocket') || t.includes('amazon.ebook')) return 'mobi';
  if (t.includes('fictionbook')) return 'fb2';
  if (t.includes('comicbook')) return 'cbz';
  return null;
}

export async function createEngine(
  container: HTMLElement,
  file: Blob,
  format: BookFormat
): Promise<{ engine: ReaderEngine; view: FoliateViewElement }> {
  if (format === 'pdf') {
    // PDF rendering is owned by PdfRenderer (PdfEngine needs container-mode
    // + callbacks). createEngine is only used for foliate formats.
    throw new Error('Use PdfRenderer for PDF books');
  }
  const view = await ensureFoliateView();
  view.style.width = '100%';
  view.style.height = '100%';
  view.style.display = 'block';
  container.appendChild(view);
  const engine = foliateViewToEngine(view);
  await engine.open(file);
  return { engine, view };
}

/**
 * Peek at a file's metadata without rendering: title/author/cover.
 * Uses foliate's `makeBook` for reflowable formats and pdfjs metadata
 * for PDFs. Falls back gracefully when a field is missing.
 */
export async function extractMetadata(
  file: File,
  format: BookFormat
): Promise<{ title?: string; author?: string; coverBlob?: Blob | null; toc: unknown[] }> {
  const pickString = (v: unknown): string | undefined => {
    if (!v) return undefined;
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return pickString(v[0]);
    if (typeof v === 'object') {
      const keys = Object.keys(v as object);
      if (keys.length) return pickString((v as any)[keys[0]]);
    }
    return undefined;
  };
  if (format === 'pdf') {
    const { extractPdfMetadata } = await import('./pdf');
    const meta = await extractPdfMetadata(file);
    return {
      title: meta.title,
      author: meta.author,
      coverBlob: meta.coverBlob ?? null,
      toc: meta.toc,
    };
  }
  const { makeBook } = (await import('../vendor/foliate-js/view.js')) as any;
  const book = await makeBook(file);
  const metadata = book.metadata ?? {};
  let coverBlob: Blob | null = null;
  try {
    coverBlob = (await book.getCover?.()) ?? null;
  } catch {
    coverBlob = null;
  }
  return {
    title: pickString(metadata.title),
    author: pickString(metadata.author) ?? pickString(metadata.creator),
    coverBlob,
    toc: Array.isArray(book.toc) ? book.toc : [],
  };
}

export { MIME_BY_EXT };
