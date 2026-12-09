import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Book,
  BookProgressEvent,
  Highlight,
  JumpTarget,
  ReaderSettings,
  TextSelectionEvent,
} from '../types';
import {
  estimateMinutesLeftInChapter,
  findPageForParagraph,
  paginateChapter,
  RenderedPage,
} from '../lib/pagination';
import {
  getFontFamilyStack,
  HIGHLIGHT_COLORS,
  resolveReaderTheme,
} from '../lib/themes';
import { FolateRenderer } from './FolateRenderer';
import type { FoliateViewApi } from './FolateRenderer';

const PdfRenderer = React.lazy(() =>
  import('./PdfRenderer').then((m) => ({ default: m.PdfRenderer }))
);

export interface BookRendererProps {
  book: Book;
  settings: ReaderSettings;
  onProgress: (event: BookProgressEvent) => void;
  onSelect: (event: TextSelectionEvent) => void;
  highlights?: Highlight[];
  jumpTarget?: JumpTarget | null;
  seekTarget?: { value: number; nonce: number } | null;
  onCenterTap?: () => void;
  onHighlightTap?: (highlight: Highlight) => void;
  onNavigateRef?: (api: { nextPage: () => void; prevPage: () => void }) => void;
  /** Engine-internal: exposed so ReaderScreen can hook TOC/search/bookmarks. */
  onEngineReady?: (api: FoliateViewApi & { toc: unknown[]; isFixedLayout: boolean }) => void;
  onEngineError?: (message: string) => void;
}

/**
 * Core reader surface abstraction.
 *
 * Real books (`book.source === 'file'`) render through the real engine —
 * foliate-js for EPUB/MOBI/AZW3/FB2/CBZ (see FolateRenderer) and pdf.js
 * for PDF (Stage 6). Sample books keep the built-in text pagination
 * renderer below. The props contract is unchanged so Library,
 * AppearanceSheet, ContentsSheet, Search, and TextSelectionMenu keep
 * working without refactoring.
 *
 * UI code never imports foliate-js or pdf.js directly — all engine access
 * is confined to `src/engine/*` and `src/components/FolateRenderer.tsx`.
 */
export const BookRenderer: React.FC<BookRendererProps> = (props) => {
  const { book, onEngineReady, onEngineError } = props;
  if (book.source === 'file' && book.format !== 'pdf') {
    return (
      <FolateRenderer
        {...props}
        onReady={onEngineReady}
        onError={onEngineError}
      />
    );
  }
  if (book.source === 'file' && book.format === 'pdf') {
    return (
      <React.Suspense
        fallback={
          <div className="w-full h-full flex items-center justify-center text-sm text-stone-500">
            Loading PDF reader…
          </div>
        }
      >
        <PdfRenderer
          {...props}
          onReady={onEngineReady as any}
          onError={onEngineError}
        />
      </React.Suspense>
    );
  }
  return <TextBookRenderer {...props} />;
};

interface TextSpanPart {
  text: string;
  highlight?: Highlight;
  isSearchMatch?: boolean;
}

function buildTextParts(
  segmentText: string,
  baseOffset: number,
  paragraphIndex: number,
  chapterHighlights: Highlight[],
  searchQuery?: string
): TextSpanPart[] {
  const segEnd = baseOffset + segmentText.length;
  const relevantHighlights = chapterHighlights.filter(
    (h) =>
      h.paragraphIndex === paragraphIndex &&
      h.endOffset > baseOffset &&
      h.startOffset < segEnd
  );

  const points = new Set<number>([0, segmentText.length]);

  for (const h of relevantHighlights) {
    points.add(Math.max(0, h.startOffset - baseOffset));
    points.add(Math.min(segmentText.length, h.endOffset - baseOffset));
  }

  const searchRanges: { start: number; end: number }[] = [];
  if (searchQuery && searchQuery.trim().length >= 2) {
    const lowerText = segmentText.toLowerCase();
    const lowerQ = searchQuery.trim().toLowerCase();
    let idx = 0;
    while (idx < lowerText.length) {
      const found = lowerText.indexOf(lowerQ, idx);
      if (found === -1) break;
      searchRanges.push({ start: found, end: found + lowerQ.length });
      points.add(found);
      points.add(found + lowerQ.length);
      idx = found + lowerQ.length;
    }
  }

  const sortedPoints = Array.from(points).sort((a, b) => a - b);
  const parts: TextSpanPart[] = [];

  for (let i = 0; i < sortedPoints.length - 1; i++) {
    const start = sortedPoints[i];
    const end = sortedPoints[i + 1];
    if (start === end) continue;

    const absStart = baseOffset + start;
    const absEnd = baseOffset + end;

    const matchingHighlight = relevantHighlights.find(
      (h) => h.startOffset <= absStart && h.endOffset >= absEnd
    );
    const isSearchMatch = searchRanges.some((r) => r.start <= start && r.end >= end);

    parts.push({
      text: segmentText.slice(start, end),
      highlight: matchingHighlight,
      isSearchMatch,
    });
  }

  return parts;
}

const TextBookRenderer: React.FC<BookRendererProps> = ({
  book,
  settings,
  onProgress,
  onSelect,
  highlights = [],
  jumpTarget,
  seekTarget,
  onCenterTap,
  onHighlightTap,
  onNavigateRef,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [viewportSize, setViewportSize] = useState({ width: 390, height: 740 });
  const [chapterIndex, setChapterIndex] = useState(
    Math.min(book.currentChapterIndex || 0, Math.max(0, book.chapters.length - 1))
  );
  const [pageIndex, setPageIndex] = useState(book.currentPageInChapter || 0);
  const [turnDirection, setTurnDirection] = useState<'next' | 'prev' | null>(null);
  const [turnKey, setTurnKey] = useState(0);
  const [activeSearchQuery, setActiveSearchQuery] = useState<string | undefined>(undefined);

  const pointerStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastEmittedRef = useRef<string>('');
  const lastSeekNonceRef = useRef<number | null>(null);

  const theme = useMemo(() => resolveReaderTheme(settings), [settings]);
  const fontStack = useMemo(() => getFontFamilyStack(settings.fontFamily), [settings.fontFamily]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const allChapterPages: RenderedPage[][] = useMemo(() => {
    return book.chapters.map((ch) =>
      paginateChapter(ch, settings, viewportSize.width, viewportSize.height)
    );
  }, [book.chapters, settings, viewportSize.width, viewportSize.height]);

  const totalBookPages = useMemo(
    () => allChapterPages.reduce((sum, chPages) => sum + chPages.length, 0),
    [allChapterPages]
  );

  const currentChapterPages = allChapterPages[chapterIndex] ?? [];
  const safePageIndex = Math.min(pageIndex, Math.max(0, currentChapterPages.length - 1));
  const currentPage = currentChapterPages[safePageIndex];

  useEffect(() => {
    if (pageIndex !== safePageIndex) {
      setPageIndex(safePageIndex);
    }
  }, [pageIndex, safePageIndex]);

  useEffect(() => {
    if (settings.readingMode !== 'paginated') return;
    const chapter = book.chapters[chapterIndex];
    if (!chapter) return;

    const pagesBefore = allChapterPages
      .slice(0, chapterIndex)
      .reduce((sum, pages) => sum + pages.length, 0);
    const absolutePage = pagesBefore + safePageIndex;
    const progress =
      totalBookPages <= 1 ? 100 : (absolutePage / (totalBookPages - 1)) * 100;

    const minutesLeft = estimateMinutesLeftInChapter(
      chapter,
      safePageIndex,
      currentChapterPages.length
    );

    const signature = `${chapterIndex}:${safePageIndex}:${currentChapterPages.length}:${Math.round(progress)}`;
    if (signature !== lastEmittedRef.current) {
      lastEmittedRef.current = signature;
      onProgress({
        progress,
        chapterIndex,
        pageInChapter: safePageIndex,
        totalPagesInChapter: currentChapterPages.length,
        chapterTitle: chapter.title,
        minutesLeftInChapter: minutesLeft,
      });
    }
  }, [
    settings.readingMode,
    book.chapters,
    chapterIndex,
    safePageIndex,
    allChapterPages,
    currentChapterPages.length,
    totalBookPages,
    onProgress,
  ]);

  useEffect(() => {
    if (!jumpTarget) return;
    const targetCh = Math.max(0, Math.min(jumpTarget.chapterIndex, book.chapters.length - 1));
    setActiveSearchQuery(jumpTarget.highlightQuery);

    if (settings.readingMode === 'paginated') {
      const chPages = allChapterPages[targetCh] ?? [];
      let targetPg = jumpTarget.pageInChapter ?? 0;
      if (jumpTarget.paragraphIndex !== undefined) {
        targetPg = findPageForParagraph(chPages, jumpTarget.paragraphIndex, 0);
      }
      setTurnDirection(null);
      setChapterIndex(targetCh);
      setPageIndex(Math.min(targetPg, Math.max(0, chPages.length - 1)));
    } else {
      setChapterIndex(targetCh);
      requestAnimationFrame(() => {
        const scroller = scrollContainerRef.current;
        if (!scroller) return;
        const selector =
          jumpTarget.paragraphIndex !== undefined
            ? `[data-chapter-index="${targetCh}"][data-paragraph-index="${jumpTarget.paragraphIndex}"]`
            : `[data-chapter-heading="${targetCh}"]`;
        const targetEl = scroller.querySelector(selector);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }
  }, [jumpTarget, allChapterPages, book.chapters.length, settings.readingMode]);

  useEffect(() => {
    if (!seekTarget || seekTarget.nonce === lastSeekNonceRef.current) return;
    lastSeekNonceRef.current = seekTarget.nonce;
    const clamped = Math.max(0, Math.min(100, seekTarget.value));

    if (settings.readingMode === 'paginated') {
      const targetAbsolute = Math.round((clamped / 100) * Math.max(0, totalBookPages - 1));
      let running = 0;
      for (let c = 0; c < allChapterPages.length; c++) {
        const count = allChapterPages[c].length;
        if (targetAbsolute < running + count || c === allChapterPages.length - 1) {
          setTurnDirection(null);
          setChapterIndex(c);
          setPageIndex(Math.max(0, targetAbsolute - running));
          break;
        }
        running += count;
      }
    } else if (scrollContainerRef.current) {
      const el = scrollContainerRef.current;
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      el.scrollTo({ top: (clamped / 100) * maxScroll, behavior: 'auto' });
    }
  }, [seekTarget, settings.readingMode, totalBookPages, allChapterPages]);

  const goToNextPage = useCallback(() => {
    setActiveSearchQuery(undefined);
    if (safePageIndex < currentChapterPages.length - 1) {
      setTurnDirection('next');
      setTurnKey((k) => k + 1);
      setPageIndex(safePageIndex + 1);
    } else if (chapterIndex < book.chapters.length - 1) {
      setTurnDirection('next');
      setTurnKey((k) => k + 1);
      setChapterIndex(chapterIndex + 1);
      setPageIndex(0);
    }
  }, [safePageIndex, currentChapterPages.length, chapterIndex, book.chapters.length]);

  const goToPrevPage = useCallback(() => {
    setActiveSearchQuery(undefined);
    if (safePageIndex > 0) {
      setTurnDirection('prev');
      setTurnKey((k) => k + 1);
      setPageIndex(safePageIndex - 1);
    } else if (chapterIndex > 0) {
      const prevChPages = allChapterPages[chapterIndex - 1] ?? [];
      setTurnDirection('prev');
      setTurnKey((k) => k + 1);
      setChapterIndex(chapterIndex - 1);
      setPageIndex(Math.max(0, prevChPages.length - 1));
    }
  }, [safePageIndex, chapterIndex, allChapterPages]);

  useEffect(() => {
    onNavigateRef?.({ nextPage: goToNextPage, prevPage: goToPrevPage });
  }, [onNavigateRef, goToNextPage, goToPrevPage]);

  const inspectTextSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return false;
    const selectedText = sel.toString().trim();
    if (!selectedText) return false;

    const range = sel.getRangeAt(0);
    let node: Node | null = range.startContainer;
    let paragraphEl: HTMLElement | null = null;
    while (node) {
      if (node instanceof HTMLElement && node.dataset.paragraphIndex !== undefined) {
        paragraphEl = node;
        break;
      }
      node = node.parentNode;
    }

    if (!paragraphEl) return false;

    const pIdx = Number(paragraphEl.dataset.paragraphIndex);
    const cIdx = Number(paragraphEl.dataset.chapterIndex ?? chapterIndex);
    const baseOffset = Number(paragraphEl.dataset.baseOffset ?? 0);

    const preRange = document.createRange();
    preRange.selectNodeContents(paragraphEl);
    preRange.setEnd(range.startContainer, range.startOffset);
    const localStart = preRange.toString().length;
    const startOffset = baseOffset + localStart;
    const endOffset = startOffset + selectedText.length;

    const rect = range.getBoundingClientRect();
    const targetChapter = book.chapters[cIdx];
    if (!targetChapter) return false;

    onSelect({
      text: selectedText,
      chapterId: targetChapter.id,
      chapterIndex: cIdx,
      paragraphIndex: pIdx,
      startOffset,
      endOffset,
      rect: {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      },
    });
    return true;
  }, [book.chapters, chapterIndex, onSelect]);

  useEffect(() => {
    let timer: number | undefined;
    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        inspectTextSelection();
      }, 280);
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [inspectTextSelection]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: Date.now(),
    };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
      inspectTextSelection();
      pointerStartRef.current = null;
      return;
    }

    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const dt = Date.now() - start.time;

    if (settings.readingMode === 'paginated' && Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0) goToNextPage();
      else goToPrevPage();
      return;
    }

    if (dt < 360 && Math.hypot(dx, dy) < 12) {
      const target = e.target as HTMLElement;
      if (target.closest('[data-highlight-id]')) {
        return;
      }

      if (settings.readingMode === 'scroll') {
        onCenterTap?.();
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width;

      if (settings.tapZoneLayout === 'edges-only') {
        if (relX < 0.16) goToPrevPage();
        else if (relX > 0.84) goToNextPage();
        else onCenterTap?.();
      } else if (settings.tapZoneLayout === 'left-handed') {
        if (relX < 0.28) goToNextPage();
        else if (relX > 0.74) goToPrevPage();
        else onCenterTap?.();
      } else {
        if (relX < 0.26) goToPrevPage();
        else if (relX > 0.74) goToNextPage();
        else onCenterTap?.();
      }
    }
  };

  const handleScrollModeScroll = () => {
    const el = scrollContainerRef.current;
    if (!el || settings.readingMode !== 'scroll') return;

    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const progress = Math.min(100, Math.max(0, (el.scrollTop / maxScroll) * 100));

    const headings = Array.from(el.querySelectorAll<HTMLElement>('[data-chapter-heading]'));
    let activeCh = 0;
    const containerTop = el.getBoundingClientRect().top;
    for (const h of headings) {
      if (h.getBoundingClientRect().top - containerTop <= 140) {
        activeCh = Number(h.dataset.chapterHeading ?? 0);
      }
    }

    setChapterIndex(activeCh);
    const ch = book.chapters[activeCh];
    if (ch) {
      onProgress({
        progress,
        chapterIndex: activeCh,
        pageInChapter: 0,
        totalPagesInChapter: 1,
        chapterTitle: ch.title,
        minutesLeftInChapter: estimateMinutesLeftInChapter(ch, 0, 1),
      });
    }
  };

  const pageAnimClass = useMemo(() => {
    if (!turnDirection || settings.pageAnimation === 'none') return '';
    if (settings.pageAnimation === 'curl') {
      return turnDirection === 'next' ? 'animate-page-curl-next' : 'animate-page-curl-prev';
    }
    return turnDirection === 'next' ? 'animate-page-slide-next' : 'animate-page-slide-prev';
  }, [turnDirection, settings.pageAnimation]);

  const proseStyle: React.CSSProperties = {
    fontFamily: fontStack,
    fontSize: `${settings.fontSize}px`,
    lineHeight: settings.lineSpacing,
    letterSpacing: `${settings.letterSpacing}em`,
    textAlign: settings.textAlign,
    hyphens: settings.hyphenation ? 'auto' : 'none',
    WebkitHyphens: settings.hyphenation ? 'auto' : 'none',
    color: theme.text,
  };

  const renderRichText = (
    text: string,
    baseOffset: number,
    cIdx: number,
    pIdx: number
  ) => {
    const chHighlights = highlights.filter((h) => h.chapterIndex === cIdx);
    const parts = buildTextParts(text, baseOffset, pIdx, chHighlights, activeSearchQuery);

    return parts.map((part, idx) => {
      if (part.highlight) {
        const hl = part.highlight;
        const colorSpec = HIGHLIGHT_COLORS[hl.color];
        return (
          <mark
            key={`${pIdx}-${idx}`}
            data-highlight-id={hl.id}
            onClick={(ev) => {
              ev.stopPropagation();
              onHighlightTap?.(hl);
            }}
            className="rounded-xs px-0.5 cursor-pointer transition-opacity active:opacity-75"
            style={{
              backgroundColor: theme.isDark ? colorSpec.bgDark : colorSpec.bgLight,
              color: 'inherit',
              textDecoration: hl.note ? 'underline dotted' : undefined,
              textUnderlineOffset: hl.note ? '3px' : undefined,
            }}
          >
            {part.text}
          </mark>
        );
      }
      if (part.isSearchMatch) {
        return (
          <mark
            key={`${pIdx}-${idx}`}
            className="rounded-xs px-0.5"
            style={{
              backgroundColor: theme.isDark
                ? 'rgba(56, 189, 248, 0.35)'
                : 'rgba(10, 132, 255, 0.24)',
              color: 'inherit',
            }}
          >
            {part.text}
          </mark>
        );
      }
      return <React.Fragment key={`${pIdx}-${idx}`}>{part.text}</React.Fragment>;
    });
  };

  const chapter = book.chapters[chapterIndex];

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-text"
      style={{ backgroundColor: theme.background, color: theme.text }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      {settings.readingMode === 'paginated' ? (
        <div
          key={`${chapterIndex}-${safePageIndex}-${turnKey}`}
          className={`w-full h-full flex flex-col justify-between pt-safe pb-safe ${pageAnimClass}`}
        >
          <div
            className="pt-4 pb-2 flex items-center justify-between text-[11px] tracking-tight truncate shrink-0"
            style={{
              paddingLeft: `${settings.margins}px`,
              paddingRight: `${settings.margins}px`,
              color: theme.muted,
            }}
          >
            <span className="truncate">{chapter?.title ?? book.title}</span>
          </div>

          <div
            className="flex-1 overflow-hidden max-w-[680px] w-full mx-auto"
            style={{
              paddingLeft: `${settings.margins}px`,
              paddingRight: `${settings.margins}px`,
              paddingTop: '8px',
            }}
          >
            {currentPage?.isChapterStart && chapter && (
              <h2
                className="font-semibold tracking-tight mb-5"
                style={{
                  fontFamily: fontStack,
                  fontSize: `${Math.round(settings.fontSize * 1.32)}px`,
                  lineHeight: 1.25,
                  color: theme.text,
                }}
              >
                {chapter.title}
              </h2>
            )}

            <div style={proseStyle}>
              {currentPage?.segments.map((seg, idx) => (
                <p
                  key={`${seg.paragraphIndex}-${seg.startOffset}-${idx}`}
                  data-chapter-index={chapterIndex}
                  data-paragraph-index={seg.paragraphIndex}
                  data-base-offset={seg.startOffset}
                  lang="en"
                  style={{
                    marginBottom: `${settings.paragraphSpacing}em`,
                  }}
                >
                  {renderRichText(seg.text, seg.startOffset, chapterIndex, seg.paragraphIndex)}
                </p>
              ))}
            </div>
          </div>

          <div
            className="pb-4 pt-2 flex items-center justify-between text-[11px] tabular-nums shrink-0"
            style={{
              paddingLeft: `${settings.margins}px`,
              paddingRight: `${settings.margins}px`,
              color: theme.muted,
            }}
          >
            <span>
              Page {safePageIndex + 1} of {Math.max(1, currentChapterPages.length)}
            </span>
            <span>
              {estimateMinutesLeftInChapter(
                chapter ?? book.chapters[0],
                safePageIndex,
                currentChapterPages.length
              )}{' '}
              min left
            </span>
          </div>
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          onScroll={handleScrollModeScroll}
          className="w-full h-full overflow-y-auto pt-safe pb-safe"
        >
          <div
            className="max-w-[680px] mx-auto py-12"
            style={{
              paddingLeft: `${settings.margins}px`,
              paddingRight: `${settings.margins}px`,
              ...proseStyle,
            }}
          >
            {book.chapters.map((ch, cIdx) => (
              <section key={ch.id} className="mb-14">
                <h2
                  data-chapter-heading={cIdx}
                  className="font-semibold tracking-tight mb-6 pt-4"
                  style={{
                    fontFamily: fontStack,
                    fontSize: `${Math.round(settings.fontSize * 1.32)}px`,
                    lineHeight: 1.25,
                    color: theme.text,
                  }}
                >
                  {ch.title}
                </h2>
                {ch.content.map((para, pIdx) => (
                  <p
                    key={`${ch.id}-p-${pIdx}`}
                    data-chapter-index={cIdx}
                    data-paragraph-index={pIdx}
                    data-base-offset={0}
                    lang="en"
                    style={{
                      marginBottom: `${settings.paragraphSpacing}em`,
                    }}
                  >
                    {renderRichText(para, 0, cIdx, pIdx)}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
