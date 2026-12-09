import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark as BookmarkIcon,
  ChevronLeft,
  List,
  Search,
} from 'lucide-react';
import {
  Book,
  BookProgressEvent,
  Highlight,
  HighlightColor,
  JumpTarget,
  TextSelectionEvent,
} from '../types';
import { useAppStore } from '../store/useAppStore';
import { resolveReaderTheme } from '../lib/themes';
import { syncKeepScreenOn } from '../lib/capacitorBridge';
import { BookRenderer } from '../components/BookRenderer';
import { AppearanceSheet } from '../components/AppearanceSheet';
import { ContentsSheet } from '../components/ContentsSheet';
import { InBookSearchSheet } from '../components/InBookSearchSheet';
import { TextSelectionMenu } from '../components/TextSelectionMenu';

interface ReaderScreenProps {
  book: Book;
}

export const ReaderScreen: React.FC<ReaderScreenProps> = ({ book }) => {
  const {
    settings,
    bookmarks,
    highlights,
    pendingJump,
    clearPendingJump,
    closeBook,
    updateBookProgress,
    updateSettings,
    toggleBookmark,
    removeBookmark,
    addHighlight,
    updateHighlightColor,
    updateHighlightNote,
    removeHighlight,
  } = useAppStore();

  const [barsVisible, setBarsVisible] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);
  const [showContents, setShowContents] = useState(false);
  const [showSearch, setShowSearch] = useState(false);

  const [selection, setSelection] = useState<TextSelectionEvent | null>(null);
  const [activeHighlight, setActiveHighlight] = useState<Highlight | null>(null);
  const [jumpTarget, setJumpTarget] = useState<JumpTarget | null>(pendingJump);
  const [seekTarget, setSeekTarget] = useState<{ value: number; nonce: number } | null>(null);
  const [sliderDraft, setSliderDraft] = useState<number | null>(null);

  const [progressInfo, setProgressInfo] = useState<BookProgressEvent>({
    progress: book.progress,
    chapterIndex: book.currentChapterIndex,
    pageInChapter: book.currentPageInChapter,
    totalPagesInChapter: 1,
    chapterTitle: book.chapters[book.currentChapterIndex]?.title ?? book.title,
    minutesLeftInChapter: 1,
  });

  const navApiRef = useRef<{ nextPage: () => void; prevPage: () => void } | null>(null);
  const engineApiRef = useRef<any>(null);
  const [engineToc, setEngineToc] = useState<unknown[] | null>(null);
  const theme = useMemo(() => resolveReaderTheme(settings), [settings]);

  // Clear store pending jump once consumed on mount
  useEffect(() => {
    if (pendingJump) {
      setJumpTarget(pendingJump);
      clearPendingJump();
    }
  }, [pendingJump, clearPendingJump]);

  // Keep screen awake when toggled on
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    syncKeepScreenOn(settings.keepScreenOn).then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
  }, [settings.keepScreenOn]);

  // Keyboard / Volume-key page turn support
  // TODO(engine): On Android Capacitor, bind native hardware volume key events
  // (VolumeUp / VolumeDown) to call navApiRef.current?.prevPage() / nextPage()
  // when settings.volumeKeyPageTurn is true.
  useEffect(() => {
    if (!settings.volumeKeyPageTurn || settings.readingMode !== 'paginated') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showAppearance || showContents || showSearch) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === 'AudioVolumeDown') {
        e.preventDefault();
        navApiRef.current?.nextPage();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'AudioVolumeUp') {
        e.preventDefault();
        navApiRef.current?.prevPage();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [settings.volumeKeyPageTurn, settings.readingMode, showAppearance, showContents, showSearch]);

  const handleProgress = useCallback(
    (event: BookProgressEvent) => {
      setProgressInfo(event);
      updateBookProgress(
        book.id,
        event.progress,
        event.chapterIndex,
        event.pageInChapter,
        event.cfi
      );
    },
    [book.id, updateBookProgress]
  );

  const handleSelect = useCallback((event: TextSelectionEvent) => {
    setActiveHighlight(null);
    setSelection(event);
    setBarsVisible(false);
  }, []);

  const handleHighlightTap = useCallback((hl: Highlight) => {
    setSelection(null);
    setActiveHighlight(hl);
    setBarsVisible(false);
  }, []);

  const handleCreateHighlight = (color: HighlightColor, note?: string) => {
    if (!selection) return;
    addHighlight({
      bookId: book.id,
      chapterId: selection.chapterId,
      chapterIndex: selection.chapterIndex,
      paragraphIndex: selection.paragraphIndex,
      startOffset: selection.startOffset,
      endOffset: selection.endOffset,
      text: selection.text,
      color,
      note,
      cfi: selection.cfi,
    });
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  };

  const isCurrentBookmarked = useMemo(
    () =>
      bookmarks.some(
        (bm) =>
          bm.bookId === book.id &&
          bm.chapterIndex === progressInfo.chapterIndex &&
          bm.pageInChapter === progressInfo.pageInChapter
      ),
    [bookmarks, book.id, progressInfo.chapterIndex, progressInfo.pageInChapter]
  );

  const handleToggleBookmark = () => {
    const isReal = book.source === 'file';
    const ch = book.chapters[progressInfo.chapterIndex];
    toggleBookmark({
      bookId: book.id,
      chapterId: ch?.id ?? `section-${progressInfo.chapterIndex}`,
      chapterIndex: progressInfo.chapterIndex,
      pageInChapter: progressInfo.pageInChapter,
      label: progressInfo.chapterTitle || ch?.title || book.title,
      excerpt: ch?.content?.[0] ? ch.content[0].slice(0, 90) + '…' : progressInfo.chapterTitle,
      cfi: isReal ? progressInfo.cfi : undefined,
    });
  };

  const brightnessScrimOpacity = Math.max(0, (1 - settings.brightness) * 0.78);
  const displayedProgress = sliderDraft ?? progressInfo.progress;

  return (
    <div
      className="fixed inset-0 z-40 overflow-hidden"
      style={{ backgroundColor: theme.background }}
    >
      {/* Core abstracted reader engine */}
      <BookRenderer
        book={book}
        settings={settings}
        highlights={highlights.filter((h) => h.bookId === book.id)}
        jumpTarget={jumpTarget}
        seekTarget={seekTarget}
        onProgress={handleProgress}
        onSelect={handleSelect}
        onToggleControls={() => setBarsVisible((v) => !v)}
        onHighlightTap={handleHighlightTap}
        onNavigateRef={(api) => {
          navApiRef.current = api;
        }}
        onEngineReady={(api) => {
          engineApiRef.current = api;
          if (Array.isArray(api.toc) && api.toc.length > 0) setEngineToc(api.toc);
        }}
        onEngineError={() => {
          /* FolateRenderer shows its own error surface */
        }}
      />

      {/* Top Reader Chrome */}
      <header
        className={`fixed top-0 left-0 right-0 z-30 pt-safe backdrop-blur-xl transition-all duration-200 ${
          barsVisible
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 -translate-y-4 pointer-events-none'
        }`}
        style={{
          backgroundColor: theme.isDark
            ? 'rgba(24, 24, 27, 0.88)'
            : 'rgba(255, 255, 255, 0.88)',
          borderBottom: `1px solid ${theme.border}`,
          color: theme.text,
        }}
      >
        <div className="max-w-3xl mx-auto h-14 px-2 sm:px-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={closeBook}
            aria-label="Back to library"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full active:bg-black/5 dark:active:bg-white/10 cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <div className="flex-1 min-w-0 text-center px-1">
            <h1 className="text-sm font-semibold truncate">{book.title}</h1>
          </div>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleToggleBookmark}
              aria-label={isCurrentBookmarked ? 'Remove bookmark' : 'Add bookmark'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full active:bg-black/5 dark:active:bg-white/10 cursor-pointer"
            >
              <BookmarkIcon
                className="w-5 h-5"
                fill={isCurrentBookmarked ? 'currentColor' : 'none'}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowSearch(true);
                setBarsVisible(false);
              }}
              aria-label="Search in book"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full active:bg-black/5 dark:active:bg-white/10 cursor-pointer"
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowContents(true);
                setBarsVisible(false);
              }}
              aria-label="Contents and notes"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full active:bg-black/5 dark:active:bg-white/10 cursor-pointer"
            >
              <List className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Bottom Reader Chrome */}
      <footer
        className={`fixed bottom-0 left-0 right-0 z-30 pb-safe backdrop-blur-xl transition-all duration-200 ${
          barsVisible
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
        style={{
          backgroundColor: theme.isDark
            ? 'rgba(24, 24, 27, 0.90)'
            : 'rgba(255, 255, 255, 0.90)',
          borderTop: `1px solid ${theme.border}`,
          color: theme.text,
        }}
      >
        <div className="max-w-3xl mx-auto px-4 pt-3 pb-3 space-y-2.5">
          {/* Chapter & Time Left */}
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium truncate">{progressInfo.chapterTitle}</span>
            <span className="tabular-nums shrink-0" style={{ color: theme.muted }}>
              {progressInfo.minutesLeftInChapter} min left in chapter
            </span>
          </div>

          {/* Progress Slider */}
          <input
            type="range"
            aria-label="Book progress"
            min={0}
            max={100}
            step={1}
            value={Math.round(displayedProgress)}
            onChange={(e) => {
              const val = Number(e.target.value);
              setSliderDraft(val);
              setSeekTarget({ value: val, nonce: Date.now() });
            }}
            onMouseUp={() => setSliderDraft(null)}
            onTouchEnd={() => setSliderDraft(null)}
            className="w-full accent-stone-900 dark:accent-sky-400 cursor-pointer"
          />

          {/* Page counter & Aa trigger */}
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs tabular-nums" style={{ color: theme.muted }}>
              {settings.readingMode === 'paginated'
                ? `Page ${progressInfo.pageInChapter + 1} of ${Math.max(
                    1,
                    progressInfo.totalPagesInChapter
                  )} · ${Math.round(displayedProgress)}%`
                : `Continuous Scroll · ${Math.round(displayedProgress)}%`}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAppearance(true);
                setBarsVisible(false);
              }}
              aria-label="Open appearance settings"
              className="min-h-[44px] px-4 rounded-full font-semibold text-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
              style={{
                backgroundColor: theme.surface,
                color: theme.text,
              }}
            >
              Aa
            </button>
          </div>
        </div>
      </footer>

      {/* Sheets & Selection Menu */}
      <AppearanceSheet
        open={showAppearance}
        settings={settings}
        onUpdate={updateSettings}
        onClose={() => setShowAppearance(false)}
        isPdf={book.format === 'pdf'}
      />

      <ContentsSheet
        open={showContents}
        book={book}
        currentChapterIndex={progressInfo.chapterIndex}
        bookmarks={bookmarks}
        highlights={highlights}
        engineToc={engineToc}
        onJump={(target) => setJumpTarget(target)}
        onRemoveBookmark={removeBookmark}
        onRemoveHighlight={removeHighlight}
        onEditHighlightNote={updateHighlightNote}
        onClose={() => setShowContents(false)}
      />

      <InBookSearchSheet
        open={showSearch}
        book={book}
        engineSearch={
          book.source === 'file' && engineApiRef.current?.search
            ? (q, cb) => engineApiRef.current!.search(q, cb)
            : undefined
        }
        onJump={(target) => setJumpTarget(target)}
        onClose={() => setShowSearch(false)}
      />

      <TextSelectionMenu
        selection={selection}
        activeHighlight={activeHighlight}
        onHighlight={handleCreateHighlight}
        onUpdateHighlightColor={(id, color) => {
          updateHighlightColor(id, color);
          setActiveHighlight((prev) => (prev ? { ...prev, color } : null));
        }}
        onUpdateHighlightNote={updateHighlightNote}
        onRemoveHighlight={removeHighlight}
        onClose={() => {
          window.getSelection()?.removeAllRanges();
          setSelection(null);
          setActiveHighlight(null);
        }}
      />

      {/* In-App Brightness Overlay */}
      {brightnessScrimOpacity > 0 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-50 bg-black pointer-events-none transition-opacity duration-150"
          style={{ opacity: brightnessScrimOpacity }}
        />
      )}
    </div>
  );
};
