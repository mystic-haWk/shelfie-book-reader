import Dexie, { type Table } from 'dexie';

export interface StoredFile {
  id: string; // book id
  blob: Blob;
  fileName: string;
  mime: string;
  size: number;
  addedAt: number;
}

export interface StoredState {
  id: string; // book id
  location?: string;
  progress: number;
  chapterIndex: number;
  pageInChapter: number;
  updatedAt: number;
}

class PagesDB extends Dexie {
  files!: Table<StoredFile, string>;
  readingState!: Table<StoredState, string>;

  constructor() {
    super('pages-reader');
    this.version(1).stores({
      files: 'id',
      readingState: 'id',
    });
  }
}

export const db = new PagesDB();

export async function saveBookFile(bookId: string, file: File): Promise<void> {
  await db.files.put({
    id: bookId,
    blob: file,
    fileName: file.name,
    mime: file.type || 'application/octet-stream',
    size: file.size,
    addedAt: Date.now(),
  });
}

export async function getBookFile(bookId: string): Promise<StoredFile | undefined> {
  return db.files.get(bookId);
}

export async function deleteBookFile(bookId: string): Promise<void> {
  await db.files.delete(bookId);
  await db.readingState.delete(bookId);
}

export async function saveReadingState(
  bookId: string,
  patch: Partial<Omit<StoredState, 'id' | 'updatedAt'>>
): Promise<void> {
  const existing = await db.readingState.get(bookId);
  await db.readingState.put({
    id: bookId,
    location: patch.location ?? existing?.location,
    progress: patch.progress ?? existing?.progress ?? 0,
    chapterIndex: patch.chapterIndex ?? existing?.chapterIndex ?? 0,
    pageInChapter: patch.pageInChapter ?? existing?.pageInChapter ?? 0,
    updatedAt: Date.now(),
  });
}

export async function getReadingState(bookId: string): Promise<StoredState | undefined> {
  return db.readingState.get(bookId);
}
