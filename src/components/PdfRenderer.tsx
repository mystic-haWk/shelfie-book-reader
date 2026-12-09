import React, { useEffect, useRef } from 'react';
import {
  Book,
  BookProgressEvent,
  Highlight,
  JumpTarget,
  ReaderSettings,
  TextSelectionEvent,
} from '../types';
import { resolveReaderTheme } from '../lib/themes';
import { getBookFile, getReadingState, saveReadingState } from '../lib/db';
import { PdfEngine, parsePdfLocation } from '../engine/pdf';
import 'pdfjs-dist/web/pdf_viewer.css';

export interface PdfRendererProps {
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
  onError?: (message: string) => void;
  onReady?: (api: any) => void;
}

export interface PdfViewApi {
  engine: PdfEngine;
  search: (query: string, cb: (r: any) => void) => Promise<void>;
  clearSearch: () => void;
  toc: unknown[];
  isFixedLayout: boolean;
}

function hlColorCss(color: string): string {
  switch (color) {
    case 'green':
      return '#4ade80';
    case 'blue':
      return '#60a5fa';
    case 'pink':
      return '#f472b6';
    case 'yellow':
    default:
      return '#facc15';
  }
}

export const PdfRenderer: React.FC<PdfRendererProps> = ({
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
  onError,
  onReady,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<PdfEngine | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const callbacksRef = useRef({ onProgress, onSelect, onHighlightTap, onCenterTap, onError, onReady });
  callbacksRef.current = { onProgress, onSelect, onHighlightTap, onCenterTap, onError, onReady };

  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const lastSeekNonceRef = useRef<number | null>(null);
  const lastJumpNonceRef = useRef<number | null>(null);
  const highlightsRef = useRef(highlights);
  highlightsRef.current = highlights;
  const appliedRef = useRef<Set<string>>(new Set());

  const theme = resolveReaderTheme(settings);
  const isDarkTheme = theme.isDark;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await getBookFile(book.id);
        if (!stored) {
          if (!cancelled) {
            setLoadError('Book file not found on this device.');
            callbacksRef.current.onError?.('Book file not found on this device.');
          }
          return;
        }
        const container = containerRef.current;
        if (!container) return;
        const engine = new PdfEngine(
          container,
          settingsRef.current.readingMode === 'scroll' ? 'scrolled' : 'paginated'
        );
        engineRef.current = engine;

        engine.onProgressCb = (p) => {
          const total = engine.numPages || 1;
          callbacksRef.current.onProgress({
            progress: Math.min(100, Math.max(0, p.fraction * 100)),
            chapterIndex: p.index,
            pageInChapter: p.index,
            totalPagesInChapter: total,
            chapterTitle: p.chapterTitle,
            minutesLeftInChapter: Math.max(1, Math.round((1 - p.fraction) * total * 0.7)),
            cfi: p.location,
          });
          void saveReadingState(book.id, {
            location: p.location,
            progress: p.fraction * 100,
            chapterIndex: p.index,
            pageInChapter: p.index,
          });
        };

        engine.onSelectionCb = (sel) => {
          callbacksRef.current.onSelect({
            text: sel.text,
            chapterId: `page-${sel.index + 1}`,
            chapterIndex: sel.index,
            paragraphIndex: 0,
            startOffset: 0,
            endOffset: sel.text.length,
            rect: sel.rect,
            cfi: sel.cfi,
            pdfPage: sel.index,
          });
        };

        engine.setOnShowAnnotation((value) => {
          if (!value.startsWith('hl:')) return;
          const hlId = value.slice(3);
          const hl = highlightsRef.current.find((h) => h.id === hlId);
          if (hl) callbacksRef.current.onHighlightTap?.(hl);
        });

        engine.onReadyCb = async () => {
          if (cancelled) return;
          // paint persisted highlights
          for (const hl of highlightsRef.current) {
            if (hl.cfi) {
              void engine.addAnnotation({
                value: hl.cfi,
                id: hl.id,
                color: hlColorCss(hl.color),
                note: hl.note,
              });
              appliedRef.current.add(hl.id);
            }
          }
          const state = await getReadingState(book.id);
          const loc = state?.location ?? book.location;
          const parsed = loc ? parsePdfLocation(loc) : null;
          const startPage = parsed ? parsed.page : 0;
          await engine.goTo(startPage);
          onNavigateRef?.({
            nextPage: () => void engine.next(),
            prevPage: () => void engine.prev(),
          });
          if (!cancelled) {
            setLoading(false);
            callbacksRef.current.onReady?.({
              engine,
              toc: engine.toc,
              isFixedLayout: true,
              search: (q: string, cb: any) => engine.search(q, cb),
              clearSearch: () => engine.clearSearch(),
            } as PdfViewApi);
          }
        };

        await engine.open(stored.blob);
      } catch (err) {
        console.error('Failed to open PDF', err);
        if (!cancelled) {
          const msg = 'Could not open this PDF. The file may be corrupt or password-protected.';
          setLoadError(msg);
          callbacksRef.current.onError?.(msg);
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      engineRef.current?.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id]);

  // settings: reading mode + dark filter
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setMode(settings.readingMode === 'scroll' ? 'scrolled' : 'paginated');
    engine.setDarkFilter(theme.isDark && settings.theme !== 'light');
  }, [settings.readingMode, settings.theme, theme.isDark]);

  // highlights sync
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const currentIds = new Set(highlights.map((h) => h.id));
    for (const id of Array.from(appliedRef.current)) {
      if (!currentIds.has(id)) {
        void engine.deleteAnnotation({ value: '', id });
        appliedRef.current.delete(id);
      }
    }
    for (const hl of highlights) {
      if (!hl.cfi) continue;
      appliedRef.current.add(hl.id);
      void engine.addAnnotation({
        value: hl.cfi,
        id: hl.id,
        color: hlColorCss(hl.color),
        note: hl.note,
      });
    }
  }, [highlights]);

  // jump targets
  useEffect(() => {
    if (!jumpTarget || jumpTarget.nonce === lastJumpNonceRef.current) return;
    lastJumpNonceRef.current = jumpTarget.nonce;
    const engine = engineRef.current;
    if (!engine) return;
    (async () => {
      try {
        if (jumpTarget.cfi) await engine.goTo(jumpTarget.cfi);
        else if (typeof jumpTarget.pdfPage === 'number') await engine.goTo(jumpTarget.pdfPage);
        else if (typeof jumpTarget.chapterIndex === 'number') await engine.goTo(jumpTarget.chapterIndex);
      } catch (e) {
        console.error('PDF jump failed', e);
      }
    })();
  }, [jumpTarget]);

  // seek
  useEffect(() => {
    if (!seekTarget || seekTarget.nonce === lastSeekNonceRef.current) return;
    lastSeekNonceRef.current = seekTarget.nonce;
    const engine = engineRef.current;
    if (!engine) return;
    void engine.goToFraction(Math.max(0, Math.min(100, seekTarget.value)) / 100);
  }, [seekTarget]);

  // tap zones / swipe
  const pointerStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
  };
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;
    const engine = engineRef.current;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const dt = Date.now() - start.time;
    if (settingsRef.current.readingMode === 'paginated' && Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0) void engine?.next();
      else void engine?.prev();
      return;
    }
    if (dt < 360 && Math.hypot(dx, dy) < 12) {
      const target = e.target as HTMLElement;
      if (target.closest('[data-pdf-hl]')) return;
      if (settingsRef.current.readingMode === 'scroll') {
        callbacksRef.current.onCenterTap?.();
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width;
      const layout = settingsRef.current.tapZoneLayout;
      if (layout === 'edges-only') {
        if (relX < 0.16) void engine?.prev();
        else if (relX > 0.84) void engine?.next();
        else callbacksRef.current.onCenterTap?.();
      } else if (layout === 'left-handed') {
        if (relX < 0.28) void engine?.next();
        else if (relX > 0.74) void engine?.prev();
        else callbacksRef.current.onCenterTap?.();
      } else {
        if (relX < 0.26) void engine?.prev();
        else if (relX > 0.74) void engine?.next();
        else callbacksRef.current.onCenterTap?.();
      }
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-text"
      style={{ backgroundColor: theme.isDark ? '#000' : '#e8e6e1', color: theme.text }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <style>{`
        .pdf-dark-filter .textLayer { color: ${theme.text}; }
      `}</style>
      {loading && !loadError && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3" style={{ backgroundColor: theme.background }}>
          <div className="w-8 h-8 rounded-full border-2 border-stone-300 border-t-stone-700 animate-spin" />
          <p className="text-sm" style={{ color: theme.muted }}>Opening PDF…</p>
        </div>
      )}
      {loadError && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 px-8 text-center" style={{ backgroundColor: theme.background }}>
          <p className="text-sm font-medium" style={{ color: theme.text }}>Couldn't open this PDF</p>
          <p className="text-xs" style={{ color: theme.muted }}>{loadError}</p>
        </div>
      )}
    </div>
  );
};
