import { Book, BookFormat } from '../types';
import { saveBookFile, saveReadingState } from './db';
import { extractMetadata, formatFromName } from '../engine/factory';

const GRADIENTS: [string, string][] = [
  ['#1E293B', '#334155'],
  ['#2D3A3A', '#4A5D5E'],
  ['#3F2E3E', '#6B4E71'],
  ['#2C3531', '#5C6E63'],
  ['#432818', '#7F4F24'],
];

function cleanTitle(rawName: string): string {
  return rawName
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export class UnsupportedBookError extends Error {}
export class CorruptBookError extends Error {}

export async function importBookFile(file: File): Promise<Book> {
  const format: BookFormat | null = formatFromName(file.name, file.type);
  if (!format) {
    throw new UnsupportedBookError(
      `“${file.name}” isn't a supported book format. Use EPUB, MOBI, AZW3, PDF, FB2, or CBZ.`
    );
  }

  let meta: Awaited<ReturnType<typeof extractMetadata>>;
  try {
    meta = await extractMetadata(file, format);
  } catch (err) {
    console.error('Import metadata extraction failed', err);
    throw new CorruptBookError(
      `Couldn't read “${file.name}”. The file may be corrupt or incomplete.`
    );
  }

  const id = `book-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await saveBookFile(id, file);
  await saveReadingState(id, { progress: 0, chapterIndex: 0, pageInChapter: 0 });

  let coverImage: string | undefined;
  if (meta.coverBlob) {
    try {
      const dataUrl = await blobToDataUrl(meta.coverBlob);
      // Keep covers reasonably small for localStorage persistence.
      coverImage = dataUrl.length < 600_000 ? dataUrl : undefined;
    } catch {
      coverImage = undefined;
    }
  }

  const now = Date.now();
  return {
    id,
    title: meta.title?.trim() || cleanTitle(file.name) || 'Untitled Book',
    author: meta.author?.trim() || 'Unknown Author',
    format,
    coverGradient: GRADIENTS[Math.floor(Math.random() * GRADIENTS.length)],
    coverImage,
    progress: 0,
    currentChapterIndex: 0,
    currentPageInChapter: 0,
    lastReadAt: now,
    addedAt: now,
    finished: false,
    collectionIds: [],
    description: undefined,
    source: 'file',
    fileName: file.name,
    chapters: [],
    toc: (meta.toc as any) ?? [],
  };
}
