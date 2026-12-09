import React, { useEffect, useRef } from 'react';
import {
  Book,
  BookProgressEvent,
  Highlight,
  JumpTarget,
  ReaderSettings,
  TextSelectionEvent,
} from '../types';
import { resolveReaderTheme, getFontFamilyStack } from '../lib/themes';
import { getBookFile, getReadingState, saveReadingState } from '../lib/db';
import { createEngine } from '../engine/factory';
import { Overlayer } from '../vendor/foliate-js/overlayer.js';
import * as CFI from '../vendor/foliate-js/epubcfi.js';

export interface FolateRendererProps {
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
  onReady?: (api: FolateViewApi) => void;
}

export interface FolateViewApi {
  view: any;
  engine: any;
  search: (query: string, cb: (r: any) => void) => Promise<void>;
  clearSearch: () => void;
  toc: unknown[];
  isFixedLayout: boolean;
}

function buildReaderCSS(settings: ReaderSettings): string {
  const fontStack = getFontFamilyStack(settings.fontFamily);
  const justify = settings.textAlign === 'justify';
  const palette = resolveReaderTheme(settings);
  return `
    @namespace epub "http://www.idpf.org/2007/ops";
    html {
      font-family: ${fontStack};
      font-size: ${settings.fontSize}px;
      line-height: ${settings.lineSpacing};
      letter-spacing: ${settings.letterSpacing}em;
      color-scheme: ${palette.isDark ? 'dark' : 'light'};
      background: ${palette.background} !important;
      color: ${palette.text} !important;
    }
    body { margin: 0; background: ${palette.background} !important; color: ${palette.text} !important; }
    a { color: ${palette.accent} !important; }
    p, li, blockquote, dd, div, span, section, article, main {
      font-family: ${fontStack} !important;
      line-height: ${settings.lineSpacing} !important;
      letter-spacing: ${settings.letterSpacing}em !important;
    }
    p, li, blockquote, dd {
      text-align: ${justify ? 'justify' : 'start'} !important;
      -webkit-hyphens: ${settings.hyphenation ? 'auto' : 'manual'} !important;
      hyphens: ${settings.hyphenation ? 'auto' : 'manual'} !important;
      hanging-punctuation: allow-end last;
      widows: 2;
      orphans: 2;
    }
    [align="left"] { text-align: left !important; }
    [align="right"] { text-align: right !important; }
    [align="center"] { text-align: center !important; }
    [align="justify"] { text-align: justify !important; }
    p { margin-bottom: ${settings.paragraphSpacing}em !important; }
    pre { white-space: pre-wrap !important; }
    img { max-width: 100% !important; height: auto !important; }
    aside[epub|type~="endnote"],
    aside[epub|type~="footnote"],
    aside[epub|type~="note"],
    aside[epub|type~="rearnote"] {
      display: none;
    }
  `;
}

function estimateMinutesLeft(fraction: number, sectionIndex: number, totalSections: number): number {
  const remaining = Math.max(0, 1 - fraction);
  const mins = Math.round(remaining * totalSections * 1.2);
  return Math.max(1, Math.min(999, mins || 1));
}

export const FolateRenderer: React.FC<FolateRendererProps> = ({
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
  const viewRef = useRef<any>(null);
  const engineRef = useRef<any>(null);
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
  const appliedHighlightsRef = useRef<Set<string>>(new Set());

  const theme = resolveReaderTheme(settings);

  // ---- Boot: load file from Dexie, open foliate view ----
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
        const { engine, view } = await createEngine(container, stored.blob, book.format);
        if (cancelled) {
          engine.destroy();
          return;
        }
        viewRef.current = view;
        engineRef.current = engine;

        const foliateView: any = view;

        // Paginator attributes from settings
        const renderer = foliateView.renderer;
        if (renderer) {
          renderer.setAttribute(
            'flow',
            settingsRef.current.readingMode === 'scroll' ? 'scrolled' : 'paginated'
          );
          if (settingsRef.current.pageAnimation !== 'none') {
            renderer.setAttribute('animated', '');
          }
          renderer.setAttribute('margin', `${Math.max(0, settingsRef.current.margins - 8)}px`);
          renderer.setAttribute('max-inline-size', '720px');
          renderer.setAttribute('max-column-count', '1');
        }

        // Apply CSS
        const css = buildReaderCSS(settingsRef.current);
        renderer?.setStyles?.(css);

        // transformTarget error guard (mirror example reader)
        foliateView.book?.transformTarget?.addEventListener('data', (e: any) => {
          e.detail.data = Promise.resolve(e.detail.data).catch(() => '');
        });

        // Relocate -> progress
        const onRelocate = (e: any) => {
          const detail = e.detail ?? {};
          const fraction: number = detail.fraction ?? 0;
          const index: number = detail.index ?? 0;
          const cfi: string = detail.cfi ?? foliateView.lastLocation?.cfi ?? '';
          const tocItem = detail.tocItem;
          const chapterTitle =
            tocItem?.label ?? detail.pageItem?.label ?? book.title;
          const totalSections = foliateView.book?.sections?.length ?? 1;
          const progress = Math.min(100, Math.max(0, fraction * 100));
          callbacksRef.current.onProgress({
            progress,
            chapterIndex: index,
            pageInChapter: 0,
            totalPagesInChapter: totalSections,
            chapterTitle,
            minutesLeftInChapter: estimateMinutesLeft(fraction, index, totalSections),
            cfi,
          });
          if (cfi) {
            void saveReadingState(book.id, {
              location: cfi,
              progress,
              chapterIndex: index,
              pageInChapter: 0,
            });
          }
        };
        foliateView.addEventListener('relocate', onRelocate);

        // Load -> attach selection listeners + paint existing highlights
        const onLoad = (e: any) => {
          const { doc, index } = e.detail;
          attachDocListeners(doc, index, foliateView);
          paintHighlightsForIndex(index);
        };
        foliateView.addEventListener('load', onLoad);

        // Annotation tap -> open existing highlight menu (Stage 4)
        const onShowAnnotation = (e: any) => {
          const cfi: string = e.detail?.value ?? '';
          const hl = highlightsRef.current.find((h) => h.cfi === cfi);
          if (hl) callbacksRef.current.onHighlightTap?.(hl);
        };
        foliateView.addEventListener('show-annotation', onShowAnnotation);

        // Draw annotation: custom highlight rendering
        const onDrawAnnotation = (e: any) => {
          const { draw, annotation } = e.detail;
          const hl = highlightsRef.current.find(
            (h) => h.cfi === annotation.value || h.id === annotation.id
          );
          const color = hl
            ? highlightColorToCss(hl.color, settingsRef.current)
            : annotation.color ?? '#facc15';
          draw(Overlayer.highlight, { color });
        };
        foliateView.addEventListener('draw-annotation', onDrawAnnotation);

        // Restore last position
        const state = await getReadingState(book.id);
        const lastLocation = state?.location ?? book.location;
        try {
          if (lastLocation) {
            await foliateView.init({ lastLocation });
          } else {
            await foliateView.init({ showTextStart: true });
          }
        } catch {
          await foliateView.init({ showTextStart: true });
        }

        // Navigate API for volume keys / keyboard
        onNavigateRef?.({
          nextPage: () => {
            void foliateView.goRight();
          },
          prevPage: () => {
            void foliateView.goLeft();
          },
        });

        if (!cancelled) {
          setLoading(false);
          callbacksRef.current.onReady?.({
            view: foliateView,
            engine,
            toc: foliateView.book?.toc ?? [],
            isFixedLayout: !!foliateView.isFixedLayout,
            search: engine.search.bind(engine),
            clearSearch: () => engine.clearSearch(),
          });
        }
      } catch (err) {
        console.error('Failed to open book', err);
        if (!cancelled) {
          const msg = 'Could not open this book. The file may be corrupt or unsupported.';
          setLoadError(msg);
          callbacksRef.current.onError?.(msg);
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      try {
        engineRef.current?.destroy();
      } catch {
        /* ignore */
      }
      engineRef.current = null;
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id]);

  // ---- Settings -> renderer (live) ----
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const renderer = view.renderer;
    if (!renderer) return;
    renderer.setAttribute(
      'flow',
      settings.readingMode === 'scroll' ? 'scrolled' : 'paginated'
    );
    if (settings.pageAnimation !== 'none') renderer.setAttribute('animated', '');
    else renderer.removeAttribute('animated');
    renderer.setAttribute('margin', `${Math.max(0, settings.margins - 8)}px`);
    renderer.setAttribute('max-inline-size', '720px');
    renderer.setAttribute('max-column-count', '1');
    renderer.setStyles?.(buildReaderCSS(settings));
  }, [settings]);

  // ---- Highlights diff -> view.addAnnotation/deleteAnnotation ----
  useEffect(() => {
    const view = viewRef.current;
    if (!view?.book) return;
    const currentIds = new Set(highlights.map((h) => h.id));
    // delete removed
    for (const id of Array.from(appliedHighlightsRef.current)) {
      if (!currentIds.has(id)) {
        const old = highlightsRef.current.find((h) => h.id === id);
        if (old?.cfi) void view.deleteAnnotation({ value: old.cfi });
        appliedHighlightsRef.current.delete(id);
      }
    }
    // add new / update color+note (re-adding redraws)
    for (const hl of highlights) {
      if (!hl.cfi) continue;
      void view.addAnnotation({ value: hl.cfi, id: hl.id, color: hl.color, note: hl.note });
      appliedHighlightsRef.current.add(hl.id);
    }
  }, [highlights]);

  function paintHighlightsForIndex(_index: number) {
    const view = viewRef.current;
    if (!view) return;
    for (const hl of highlightsRef.current) {
      if (!hl.cfi) continue;
      // addAnnotation resolves CFI -> section; the view's overlayer only
      // paints when that section is loaded, so calling blindly is safe.
      void view.addAnnotation({ value: hl.cfi, id: hl.id, color: hl.color, note: hl.note });
      appliedHighlightsRef.current.add(hl.id);
    }
  }

  function attachDocListeners(doc: Document, index: number, view: any) {
    let docPointerStart: { x: number; y: number; time: number } | null = null;
    doc.addEventListener('pointerdown', (e: PointerEvent) => {
      docPointerStart = { x: e.clientX, y: e.clientY, time: Date.now() };
    });
    doc.addEventListener('pointerup', (e: PointerEvent) => {
      const start = docPointerStart;
      docPointerStart = null;
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const dt = Date.now() - start.time;

      const sel = doc.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim()) return;

      if (settingsRef.current.readingMode === 'paginated' && Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (dx < 0) void view.goRight();
        else void view.goLeft();
        return;
      }

      if (dt < 360 && Math.hypot(dx, dy) < 12) {
        if (settingsRef.current.readingMode === 'scroll') {
          callbacksRef.current.onCenterTap?.();
          return;
        }
        const width = doc.defaultView?.innerWidth || window.innerWidth;
        const relX = e.clientX / width;
        const layout = settingsRef.current.tapZoneLayout;
        if (layout === 'edges-only') {
          if (relX < 0.16) void view.goLeft();
          else if (relX > 0.84) void view.goRight();
          else callbacksRef.current.onCenterTap?.();
        } else if (layout === 'left-handed') {
          if (relX < 0.28) void view.goRight();
          else if (relX > 0.74) void view.goLeft();
          else callbacksRef.current.onCenterTap?.();
        } else {
          if (relX < 0.26) {
            console.log('TAP LEFT', relX);
            void view.goLeft();
          } else if (relX > 0.74) {
            console.log('TAP RIGHT', relX);
            void view.goRight();
          } else {
            console.log('CENTER TAP', relX);
            callbacksRef.current.onCenterTap?.();
          }
        }
      }
    });

    let timer: number | undefined;
    const inspect = () => {
      const sel = doc.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) return;
      const range = sel.getRangeAt(0);
      const text = sel.toString();
      if (!text.trim()) return;
      let cfi = '';
      try {
        cfi = view.getCFI(index, range);
      } catch {
        cfi = '';
      }
      const rect = range.getBoundingClientRect();
      // Map iframe-local rect to host coordinates via frameElement.
      let ox = 0;
      let oy = 0;
      try {
        const frameEl = (doc.defaultView as any)?.frameElement as HTMLElement | null;
        const fr = frameEl?.getBoundingClientRect();
        if (fr) {
          ox = fr.left;
          oy = fr.top;
        }
      } catch {
        /* ignore */
      }
      callbacksRef.current.onSelect({
        text: text,
        chapterId: `section-${index}`,
        chapterIndex: index,
        paragraphIndex: 0,
        startOffset: 0,
        endOffset: text.length,
        rect: {
          top: oy + rect.top,
          left: ox + rect.left,
          width: rect.width,
          height: rect.height,
        },
        cfi,
      });
    };
    doc.addEventListener('selectionchange', () => {
      const sel = doc.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(inspect, 280);
    });
    doc.addEventListener('mouseup', () => window.setTimeout(inspect, 50));
    doc.addEventListener('touchend', () => window.setTimeout(inspect, 50));
  }

  // ---- Jump targets (TOC / bookmarks / highlights / search) ----
  useEffect(() => {
    if (!jumpTarget || jumpTarget.nonce === lastJumpNonceRef.current) return;
    lastJumpNonceRef.current = jumpTarget.nonce;
    const view = viewRef.current;
    if (!view) return;
    (async () => {
      try {
        if (jumpTarget.cfi) {
          await view.goTo(jumpTarget.cfi);
        } else if (jumpTarget.href) {
          await view.goTo(jumpTarget.href);
        } else if (typeof jumpTarget.chapterIndex === 'number') {
          await view.goTo(jumpTarget.chapterIndex);
        }
      } catch (e) {
        console.error('Jump failed', e);
      }
    })();
  }, [jumpTarget]);

  // ---- Seek (progress slider) ----
  useEffect(() => {
    if (!seekTarget || seekTarget.nonce === lastSeekNonceRef.current) return;
    lastSeekNonceRef.current = seekTarget.nonce;
    const view = viewRef.current;
    if (!view) return;
    const fraction = Math.max(0, Math.min(100, seekTarget.value)) / 100;
    void view.goToFraction?.(fraction).catch(() => {
      // Fall through: goToFraction may be undefined on some renderers
      void view.goTo?.(fraction);
    });
  }, [seekTarget]);

  // ---- Tap zones & swipe (overlay on host container) ----
  const pointerStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const dt = Date.now() - start.time;

    // If a selection exists in any loaded doc, don't treat as tap.
    const view = viewRef.current;
    if (view) {
      try {
        const contents = view.renderer?.getContents?.() ?? [];
        for (const c of contents) {
          const sel = c.doc?.getSelection?.();
          if (sel && !sel.isCollapsed && sel.toString().trim()) return;
        }
      } catch {
        /* ignore */
      }
    }

    if (settingsRef.current.readingMode === 'paginated' && Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0) view?.goRight();
      else view?.goLeft();
      return;
    }

    if (dt < 360 && Math.hypot(dx, dy) < 12) {
      if (settingsRef.current.readingMode === 'scroll') {
        callbacksRef.current.onCenterTap?.();
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width;
      const layout = settingsRef.current.tapZoneLayout;
      if (layout === 'edges-only') {
        if (relX < 0.16) void view?.goLeft();
        else if (relX > 0.84) void view?.goRight();
        else callbacksRef.current.onCenterTap?.();
      } else if (layout === 'left-handed') {
        if (relX < 0.28) void view?.goRight();
        else if (relX > 0.74) void view?.goLeft();
        else callbacksRef.current.onCenterTap?.();
      } else {
        if (relX < 0.26) void view?.goLeft();
        else if (relX > 0.74) void view?.goRight();
        else callbacksRef.current.onCenterTap?.();
      }
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-text"
      style={{ backgroundColor: theme.background, color: theme.text }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <style>{`
        foliate-view { width: 100%; height: 100%; display: block; }
        foliate-view::part(filter) { background: ${theme.background}; }
      `}</style>
      {loading && !loadError && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3" style={{ backgroundColor: theme.background }}>
          <div className="w-8 h-8 rounded-full border-2 border-stone-300 border-t-stone-700 animate-spin" />
          <p className="text-sm" style={{ color: theme.muted }}>Opening book…</p>
        </div>
      )}
      {loadError && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 px-8 text-center" style={{ backgroundColor: theme.background }}>
          <p className="text-sm font-medium" style={{ color: theme.text }}>Couldn't open this book</p>
          <p className="text-xs" style={{ color: theme.muted }}>{loadError}</p>
        </div>
      )}
    </div>
  );
};

function highlightColorToCss(color: string, _settings: ReaderSettings): string {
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

export { CFI };
