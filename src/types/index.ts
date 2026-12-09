export type BookFormat = 'epub' | 'mobi' | 'azw3' | 'pdf' | 'fb2' | 'cbz';

export interface Chapter {
  id: string;
  title: string;
  content: string[];
}

export interface Book {
  id: string;
  title: string;
  author: string;
  format: BookFormat;
  coverGradient: [string, string];
  coverImage?: string;
  progress: number; // 0 to 100, may be fractional (e.g. 0.3 at first page of a large book); round for display
  currentChapterIndex: number;
  currentPageInChapter: number;
  lastReadAt: number;
  addedAt: number;
  finished: boolean;
  collectionIds: string[];
  chapters: Chapter[];
  description?: string;
  /**
   * Real imported files live in IndexedDB and are rendered by the real
   * engine (foliate-js / pdf.js). Sample books have no `source` and keep
   * using the built-in text pagination renderer.
   */
  source?: 'file';
  /** File name (also indexed in the Dexie `files` table under the book id). */
  fileName?: string;
  /** foliate CFI of the last reading position (persisted in Dexie). */
  location?: string;
  /** Folded TOC for real books, populated from the engine book object. */
  toc?: TocItem[];
}

export interface TocItem {
  label: string;
  href: string;
  subitems?: TocItem[];
}

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';

export interface Highlight {
  id: string;
  bookId: string;
  chapterId: string;
  chapterIndex: number;
  paragraphIndex: number;
  startOffset: number;
  endOffset: number;
  text: string;
  note?: string;
  color: HighlightColor;
  createdAt: number;
  /** foliate CFI range for real books; takes precedence over offsets. */
  cfi?: string;
}

export interface Bookmark {
  id: string;
  bookId: string;
  chapterId: string;
  chapterIndex: number;
  pageInChapter: number;
  label: string;
  excerpt: string;
  createdAt: number;
  /** foliate CFI / pdf page number for real books; takes precedence. */
  cfi?: string;
}

export interface Collection {
  id: string;
  name: string;
  createdAt: number;
}

export type FontFamilyOption = 'serif' | 'sans' | 'dyslexic' | 'mono';
export type ReadingTheme = 'light' | 'dark' | 'sepia' | 'amoled' | 'custom';
export type ReadingMode = 'paginated' | 'scroll';
export type PageAnimation = 'slide' | 'curl' | 'none';
export type TapZoneLayout = 'standard' | 'left-handed' | 'edges-only';
export type ThemeAutoSwitch = 'system' | 'schedule' | 'off';

export interface CustomThemeColors {
  background: string;
  text: string;
}

/**
 * Single unified settings object so it can be passed straight to
 * <BookRenderer book={...} settings={...} /> and later mapped to foliate-js / pdf.js.
 */
export interface ReaderSettings {
  fontFamily: FontFamilyOption;
  fontSize: number; // px (14 - 28)
  lineSpacing: number; // multiplier (1.2 - 2.2)
  letterSpacing: number; // em (-0.02 - 0.12)
  paragraphSpacing: number; // em (0.4 - 2.0)
  margins: number; // px horizontal padding (12 - 44)
  textAlign: 'left' | 'justify';
  hyphenation: boolean;
  theme: ReadingTheme;
  customTheme: CustomThemeColors;
  brightness: number; // 0.35 - 1.0 (in-app overlay dimming)
  keepScreenOn: boolean;
  readingMode: ReadingMode;
  pageAnimation: PageAnimation;
  tapZoneLayout: TapZoneLayout;
  volumeKeyPageTurn: boolean;
  themeAutoSwitch: ThemeAutoSwitch;
  scheduleStart: string; // HH:mm
  scheduleEnd: string; // HH:mm
}

export type LibraryViewMode = 'grid' | 'list';
export type LibrarySortBy = 'recent' | 'title' | 'author' | 'progress';

export interface LibraryPrefs {
  viewMode: LibraryViewMode;
  sortBy: LibrarySortBy;
  formatFilter: BookFormat | 'all';
}

export interface BookProgressEvent {
  progress: number;
  chapterIndex: number;
  pageInChapter: number;
  totalPagesInChapter: number;
  chapterTitle: string;
  minutesLeftInChapter: number;
  /** foliate CFI for real books. */
  cfi?: string;
}

export interface TextSelectionEvent {
  text: string;
  chapterId: string;
  chapterIndex: number;
  paragraphIndex: number;
  startOffset: number;
  endOffset: number;
  rect: {
    top: number;
    left: number;
    width: number;
    height: number;
  };
  /** foliate CFI range for real books. */
  cfi?: string;
  /** PDF page number (0-based) for real PDFs. */
  pdfPage?: number;
}

export interface JumpTarget {
  chapterIndex: number;
  pageInChapter?: number;
  paragraphIndex?: number;
  highlightQuery?: string;
  nonce: number;
  /** foliate CFI for real books; takes precedence over index fields. */
  cfi?: string;
  /** foliate TOC href for real books. */
  href?: string;
  /** PDF page number (0-based) for real PDFs. */
  pdfPage?: number;
}
