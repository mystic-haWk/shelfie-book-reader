import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  Book,
  Bookmark,
  Collection,
  Highlight,
  HighlightColor,
  JumpTarget,
  LibraryPrefs,
  ReaderSettings,
} from '../types';
import { INITIAL_COLLECTIONS, SAMPLE_BOOKS } from '../lib/sampleBooks';

export type AppNavTab = 'library' | 'search' | 'settings';

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  fontFamily: 'serif',
  fontSize: 18,
  lineSpacing: 1.62,
  letterSpacing: 0,
  paragraphSpacing: 0.9,
  margins: 24,
  textAlign: 'left',
  hyphenation: true,
  theme: 'light',
  customTheme: {
    background: '#F4F1EA',
    text: '#2B2926',
  },
  brightness: 1,
  keepScreenOn: false,
  readingMode: 'paginated',
  pageAnimation: 'slide',
  tapZoneLayout: 'standard',
  volumeKeyPageTurn: true,
  themeAutoSwitch: 'system',
  scheduleStart: '20:30',
  scheduleEnd: '07:00',
};

export const DEFAULT_LIBRARY_PREFS: LibraryPrefs = {
  viewMode: 'grid',
  sortBy: 'recent',
  formatFilter: 'all',
};

interface AppState {
  books: Book[];
  collections: Collection[];
  bookmarks: Bookmark[];
  highlights: Highlight[];
  settings: ReaderSettings;
  libraryPrefs: LibraryPrefs;
  activeTab: AppNavTab;
  openBookId: string | null;
  pendingJump: JumpTarget | null;

  // Navigation
  setActiveTab: (tab: AppNavTab) => void;
  openBook: (bookId: string, jump?: JumpTarget) => void;
  closeBook: () => void;
  clearPendingJump: () => void;

  // Library
  addBook: (book: Book) => void;
  updateBookProgress: (
    bookId: string,
    progress: number,
    chapterIndex: number,
    pageInChapter: number,
    location?: string
  ) => void;
  toggleBookFinished: (bookId: string) => void;
  removeBook: (bookId: string) => void;
  toggleBookInCollection: (bookId: string, collectionId: string) => void;
  createCollection: (name: string) => Collection;
  deleteCollection: (collectionId: string) => void;
  updateLibraryPrefs: (patch: Partial<LibraryPrefs>) => void;
  restoreSampleLibrary: () => void;

  // Bookmarks
  toggleBookmark: (payload: Omit<Bookmark, 'id' | 'createdAt'>) => boolean;
  removeBookmark: (bookmarkId: string) => void;

  // Highlights & Notes
  addHighlight: (payload: Omit<Highlight, 'id' | 'createdAt'>) => Highlight;
  updateHighlightNote: (highlightId: string, note: string) => void;
  updateHighlightColor: (highlightId: string, color: HighlightColor) => void;
  removeHighlight: (highlightId: string) => void;

  // Reader Settings
  updateSettings: (patch: Partial<ReaderSettings>) => void;
  resetSettings: () => void;
}

const INITIAL_HIGHLIGHTS: Highlight[] = [
  {
    id: 'hl-seed-1',
    bookId: 'book-glass-harbor',
    chapterId: 'gh-ch1',
    chapterIndex: 0,
    paragraphIndex: 1,
    startOffset: 0,
    endOffset: 94,
    text: 'Clara kept the ledger beside the kerosene stove where the salt damp could not curl its corners.',
    note: 'Great opening detail grounding the setting.',
    color: 'yellow',
    createdAt: Date.now() - 86400000,
  },
  {
    id: 'hl-seed-2',
    bookId: 'book-quiet-grids',
    chapterId: 'qg-ch1',
    chapterIndex: 0,
    paragraphIndex: 0,
    startOffset: 0,
    endOffset: 109,
    text: 'A margin is not wasted space; it is the quiet room in which the eye rests before turning back to the beginning',
    color: 'blue',
    createdAt: Date.now() - 172800000,
  },
];

const INITIAL_BOOKMARKS: Bookmark[] = [
  {
    id: 'bm-seed-1',
    bookId: 'book-glass-harbor',
    chapterId: 'gh-ch2',
    chapterIndex: 1,
    pageInChapter: 0,
    label: 'Chapter 2: The Cartographer’s Ledger',
    excerpt: 'By four o’clock the sky darkened to the color of wet slate...',
    createdAt: Date.now() - 43200000,
  },
];

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      books: SAMPLE_BOOKS,
      collections: INITIAL_COLLECTIONS,
      bookmarks: INITIAL_BOOKMARKS,
      highlights: INITIAL_HIGHLIGHTS,
      settings: DEFAULT_READER_SETTINGS,
      libraryPrefs: DEFAULT_LIBRARY_PREFS,
      activeTab: 'library',
      openBookId: null,
      pendingJump: null,

      setActiveTab: (tab) => set({ activeTab: tab }),

      openBook: (bookId, jump) =>
        set((state) => ({
          openBookId: bookId,
          pendingJump: jump ?? null,
          books: state.books.map((b) =>
            b.id === bookId ? { ...b, lastReadAt: Date.now() } : b
          ),
        })),

      closeBook: () => set({ openBookId: null, pendingJump: null }),

      clearPendingJump: () => set({ pendingJump: null }),

      addBook: (book) =>
        set((state) => ({
          books: [book, ...state.books],
        })),

      updateBookProgress: (bookId, progress, chapterIndex, pageInChapter, location) =>
        set((state) => ({
          books: state.books.map((b) =>
            b.id === bookId
              ? {
                  ...b,
                  // Keep a fractional percent so "opened but barely started"
                  // stays > 0 (foliate reports ~0.3% at the first page of a
                  // large book; percent labels round for display).
                  progress: Math.max(0, Math.min(100, progress)),
                  currentChapterIndex: chapterIndex,
                  currentPageInChapter: pageInChapter,
                  location: location ?? b.location,
                  lastReadAt: Date.now(),
                  finished: progress >= 99 ? true : b.finished,
                }
              : b
          ),
        })),

      toggleBookFinished: (bookId) =>
        set((state) => ({
          books: state.books.map((b) => {
            if (b.id !== bookId) return b;
            const nextFinished = !b.finished;
            return {
              ...b,
              finished: nextFinished,
              progress: nextFinished ? 100 : Math.min(b.progress, 95),
              lastReadAt: Date.now(),
            };
          }),
        })),

      removeBook: (bookId) =>
        set((state) => ({
          books: state.books.filter((b) => b.id !== bookId),
          bookmarks: state.bookmarks.filter((bm) => bm.bookId !== bookId),
          highlights: state.highlights.filter((hl) => hl.bookId !== bookId),
          openBookId: state.openBookId === bookId ? null : state.openBookId,
        })),

      toggleBookInCollection: (bookId, collectionId) =>
        set((state) => ({
          books: state.books.map((b) => {
            if (b.id !== bookId) return b;
            const exists = b.collectionIds.includes(collectionId);
            return {
              ...b,
              collectionIds: exists
                ? b.collectionIds.filter((id) => id !== collectionId)
                : [...b.collectionIds, collectionId],
            };
          }),
        })),

      createCollection: (name) => {
        const clean = name.trim();
        const existing = get().collections.find(
          (c) => c.name.toLowerCase() === clean.toLowerCase()
        );
        if (existing) return existing;

        const created: Collection = {
          id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: clean,
          createdAt: Date.now(),
        };
        set((state) => ({
          collections: [...state.collections, created],
        }));
        return created;
      },

      deleteCollection: (collectionId) =>
        set((state) => ({
          collections: state.collections.filter((c) => c.id !== collectionId),
          books: state.books.map((b) => ({
            ...b,
            collectionIds: b.collectionIds.filter((id) => id !== collectionId),
          })),
        })),

      updateLibraryPrefs: (patch) =>
        set((state) => ({
          libraryPrefs: { ...state.libraryPrefs, ...patch },
        })),

      restoreSampleLibrary: () =>
        set({
          books: SAMPLE_BOOKS,
          collections: INITIAL_COLLECTIONS,
          bookmarks: INITIAL_BOOKMARKS,
          highlights: INITIAL_HIGHLIGHTS,
        }),

      toggleBookmark: (payload) => {
        const existing = get().bookmarks.find(
          (bm) =>
            bm.bookId === payload.bookId &&
            bm.chapterIndex === payload.chapterIndex &&
            bm.pageInChapter === payload.pageInChapter
        );
        if (existing) {
          set((state) => ({
            bookmarks: state.bookmarks.filter((bm) => bm.id !== existing.id),
          }));
          return false;
        }
        const created: Bookmark = {
          ...payload,
          id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
        };
        set((state) => ({
          bookmarks: [created, ...state.bookmarks],
        }));
        return true;
      },

      removeBookmark: (bookmarkId) =>
        set((state) => ({
          bookmarks: state.bookmarks.filter((bm) => bm.id !== bookmarkId),
        })),

      addHighlight: (payload) => {
        const created: Highlight = {
          ...payload,
          id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
        };
        set((state) => ({
          highlights: [created, ...state.highlights],
        }));
        return created;
      },

      updateHighlightNote: (highlightId, note) =>
        set((state) => ({
          highlights: state.highlights.map((hl) =>
            hl.id === highlightId ? { ...hl, note: note.trim() || undefined } : hl
          ),
        })),

      updateHighlightColor: (highlightId, color) =>
        set((state) => ({
          highlights: state.highlights.map((hl) =>
            hl.id === highlightId ? { ...hl, color } : hl
          ),
        })),

      removeHighlight: (highlightId) =>
        set((state) => ({
          highlights: state.highlights.filter((hl) => hl.id !== highlightId),
        })),

      updateSettings: (patch) =>
        set((state) => ({
          settings: { ...state.settings, ...patch },
        })),

      resetSettings: () => set({ settings: DEFAULT_READER_SETTINGS }),
    }),
    {
      name: 'pages-reader-storage-v1',
      partialize: (state) => ({
        books: state.books,
        collections: state.collections,
        bookmarks: state.bookmarks,
        highlights: state.highlights,
        settings: state.settings,
        libraryPrefs: state.libraryPrefs,
      }),
    }
  )
);
