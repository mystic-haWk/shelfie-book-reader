import { Book, Chapter, ReaderSettings } from '../types';

export interface PageSegment {
  paragraphIndex: number;
  startOffset: number;
  endOffset: number;
  text: string;
  isContinuation: boolean;
}

export interface RenderedPage {
  pageIndex: number;
  isChapterStart: boolean;
  segments: PageSegment[];
}

/**
 * Deterministic text pagination for sample prose chapters.
 * Calculates how many lines fit inside the viewport based on fontSize, lineSpacing,
 * letterSpacing, paragraphSpacing, and horizontal margins, then splits paragraphs cleanly
 * at word boundaries while preserving original paragraphIndex and character offsets
 * so persistent highlights and search jumps stay aligned.
 *
 * TODO(engine): When foliate-js / pdf.js are wired into <BookRenderer />, native CSS column
 * pagination or PDF canvas page rendering will replace this layout calculator.
 */
export function paginateChapter(
  chapter: Chapter,
  settings: ReaderSettings,
  viewportWidth: number,
  viewportHeight: number
): RenderedPage[] {
  const safeWidth = Math.max(240, Math.min(680, viewportWidth - settings.margins * 2));
  const safeHeight = Math.max(260, viewportHeight - 116); // Reserve top/bottom breathing room

  const fontScale = settings.fontFamily === 'mono' ? 0.62 : settings.fontFamily === 'dyslexic' ? 0.56 : 0.52;
  const letterExtra = Math.max(0, settings.letterSpacing) * settings.fontSize * 0.85;
  const avgCharWidth = settings.fontSize * fontScale + letterExtra;
  const charsPerLine = Math.max(22, Math.floor(safeWidth / avgCharWidth));

  const lineHeightPx = settings.fontSize * settings.lineSpacing;
  const paragraphGapLines = (settings.paragraphSpacing * settings.fontSize) / lineHeightPx;
  const maxLinesPerPage = Math.max(6, Math.floor(safeHeight / lineHeightPx));

  const pages: RenderedPage[] = [];
  let currentSegments: PageSegment[] = [];
  // Chapter title takes roughly 4 lines on page 0
  let usedLines = 4.2;
  let isFirstPage = true;

  const flushPage = () => {
    if (currentSegments.length > 0 || isFirstPage) {
      pages.push({
        pageIndex: pages.length,
        isChapterStart: isFirstPage,
        segments: currentSegments,
      });
      currentSegments = [];
      usedLines = 0;
      isFirstPage = false;
    }
  };

  chapter.content.forEach((paragraph, paragraphIndex) => {
    let cursor = 0;
    let isContinuation = false;

    while (cursor < paragraph.length) {
      const remainingLines = maxLinesPerPage - usedLines;

      // If almost no room left on page, start a fresh page
      if (remainingLines < 2) {
        flushPage();
      }

      const availableLines = Math.max(2, Math.floor(maxLinesPerPage - usedLines));
      const maxCharsFit = availableLines * charsPerLine;
      const remainingText = paragraph.slice(cursor);

      if (remainingText.length <= maxCharsFit) {
        const estimatedLines = Math.max(1, Math.ceil(remainingText.length / charsPerLine));
        currentSegments.push({
          paragraphIndex,
          startOffset: cursor,
          endOffset: paragraph.length,
          text: remainingText,
          isContinuation,
        });
        usedLines += estimatedLines + paragraphGapLines;
        cursor = paragraph.length;
      } else {
        // Slice cleanly at a whitespace boundary before maxCharsFit
        let sliceEnd = maxCharsFit;
        const spaceIdx = remainingText.lastIndexOf(' ', maxCharsFit);
        if (spaceIdx > Math.floor(maxCharsFit * 0.45)) {
          sliceEnd = spaceIdx + 1;
        }
        const chunk = remainingText.slice(0, sliceEnd);
        currentSegments.push({
          paragraphIndex,
          startOffset: cursor,
          endOffset: cursor + sliceEnd,
          text: chunk.trimEnd(),
          isContinuation,
        });
        cursor += sliceEnd;
        isContinuation = true;
        flushPage();
      }
    }
  });

  if (currentSegments.length > 0 || pages.length === 0) {
    flushPage();
  }

  return pages;
}

export function findPageForParagraph(
  pages: RenderedPage[],
  paragraphIndex: number,
  charOffset = 0
): number {
  for (let i = 0; i < pages.length; i++) {
    const match = pages[i].segments.find(
      (seg) =>
        seg.paragraphIndex === paragraphIndex &&
        charOffset >= seg.startOffset &&
        charOffset <= seg.endOffset
    );
    if (match) return i;
  }
  const fallback = pages.findIndex((p) =>
    p.segments.some((s) => s.paragraphIndex === paragraphIndex)
  );
  return fallback >= 0 ? fallback : 0;
}

export function estimateMinutesLeftInChapter(
  chapter: Chapter,
  currentPage: number,
  totalPages: number
): number {
  const totalWords = chapter.content.reduce(
    (sum, p) => sum + p.split(/\s+/).filter(Boolean).length,
    0
  );
  const wordsPerMinute = 220;
  const fractionRemaining = totalPages > 0 ? Math.max(0, (totalPages - currentPage) / totalPages) : 1;
  const mins = Math.ceil((totalWords * fractionRemaining) / wordsPerMinute);
  return Math.max(1, mins);
}

export interface SearchMatch {
  bookId: string;
  bookTitle: string;
  chapterIndex: number;
  chapterTitle: string;
  paragraphIndex: number;
  startOffset: number;
  endOffset: number;
  before: string;
  match: string;
  after: string;
}

export function searchInBook(book: Book, query: string): SearchMatch[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const lowerQuery = trimmed.toLowerCase();
  const results: SearchMatch[] = [];

  book.chapters.forEach((chapter, chapterIndex) => {
    chapter.content.forEach((paragraph, paragraphIndex) => {
      const lowerPara = paragraph.toLowerCase();
      let searchFrom = 0;

      while (searchFrom < lowerPara.length) {
        const idx = lowerPara.indexOf(lowerQuery, searchFrom);
        if (idx === -1) break;

        const contextStart = Math.max(0, idx - 44);
        const contextEnd = Math.min(paragraph.length, idx + trimmed.length + 56);
        const prefix = contextStart > 0 ? '…' : '';
        const suffix = contextEnd < paragraph.length ? '…' : '';

        results.push({
          bookId: book.id,
          bookTitle: book.title,
          chapterIndex,
          chapterTitle: chapter.title,
          paragraphIndex,
          startOffset: idx,
          endOffset: idx + trimmed.length,
          before: prefix + paragraph.slice(contextStart, idx),
          match: paragraph.slice(idx, idx + trimmed.length),
          after: paragraph.slice(idx + trimmed.length, contextEnd) + suffix,
        });

        searchFrom = idx + trimmed.length;
        if (results.length >= 60) return;
      }
    });
  });

  return results;
}
