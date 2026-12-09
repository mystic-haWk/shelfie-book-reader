import { Book, BookFormat } from '../types';

/**
 * TODO(engine): Replace placeholder file ingestion with real format parsers:
 * - Use foliate-js (makeBook / View) for .epub, .mobi, .azw3, .fb2, and .cbz
 * - Use pdfjs-dist for .pdf documents
 * - Extract cover blobs, real metadata (title, author), and TOC tree
 */
export async function importBookPlaceholder(file: File): Promise<Book> {
  const rawName = file.name;
  const extMatch = rawName.match(/\.([a-z0-9]+)$/i);
  const ext = (extMatch?.[1]?.toLowerCase() ?? 'epub') as BookFormat;
  const supported: BookFormat[] = ['epub', 'mobi', 'azw3', 'pdf', 'fb2', 'cbz'];
  const format: BookFormat = supported.includes(ext) ? ext : 'epub';

  const cleanTitle = rawName
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const gradients: [string, string][] = [
    ['#1E293B', '#334155'],
    ['#2D3A3A', '#4A5D5E'],
    ['#3F2E3E', '#6B4E71'],
    ['#2C3531', '#5C6E63'],
    ['#432818', '#7F4F24'],
  ];
  const palette = gradients[Math.floor(Math.random() * gradients.length)];

  return {
    id: `imported-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: cleanTitle || 'Untitled Book',
    author: 'Imported Document',
    format,
    coverGradient: palette,
    progress: 0,
    currentChapterIndex: 0,
    currentPageInChapter: 0,
    lastReadAt: Date.now(),
    addedAt: Date.now(),
    finished: false,
    collectionIds: [],
    description: `Placeholder entry created from ${rawName}. Connect foliate-js or pdf.js to parse full contents.`,
    chapters: [
      {
        id: 'imported-ch-1',
        title: 'Chapter 1: Imported Preview',
        content: [
          `This placeholder book was created from "${rawName}" (${format.toUpperCase()}).`,
          'TODO(engine): When foliate-js (for EPUB, MOBI, AZW3, FB2, CBZ) and pdf.js (for PDF) are connected inside <BookRenderer />, the real document spine, embedded fonts, cover art, and table of contents from this file will render here automatically.',
          'Meanwhile, all reader controls—pagination, continuous scroll, appearance presets, bookmarks, text highlights, notes, and in-book search—remain fully interactive on this preview chapter so you can test the reading experience end to end.',
          'Turn to the next page or switch to continuous scroll inside the Appearance sheet to preview how your typography and margin preferences shape the reading surface.',
        ],
      },
      {
        id: 'imported-ch-2',
        title: 'Chapter 2: Reading Notes',
        content: [
          'Good typography disappears behind the prose. Whether you prefer a warm sepia canvas late at night, crisp daylight serif type in the morning, or pure AMOLED black with reduced brightness, your settings carry forward across every volume in your library.',
          'Try selecting any sentence on this page to highlight it in one of four translucent ink colors, attach a reading note, or look up a word in the dictionary sheet.',
        ],
      },
    ],
  };
}

/**
 * Attempts to acquire a browser WakeLock when "Keep screen on" is enabled.
 * TODO(engine): When wrapped with Capacitor for Android, call
 * `@capacitor-community/keep-awake` (KeepAwake.keepAwake() / allowSleep()).
 */
export async function syncKeepScreenOn(enabled: boolean): Promise<() => void> {
  let sentinel: { release: () => Promise<void> } | null = null;

  if (enabled && typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
    try {
      const navWithWakeLock = navigator as Navigator & {
        wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      sentinel = await navWithWakeLock.wakeLock.request('screen');
    } catch {
      // Browser iframe or battery saver may reject WakeLock silently.
    }
  }

  return () => {
    if (sentinel) {
      sentinel.release().catch(() => {});
    }
  };
}
