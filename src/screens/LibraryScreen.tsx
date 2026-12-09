import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  FolderOpen,
  LayoutGrid,
  List as ListIcon,
  MoreHorizontal,
  Plus,
  Search,
} from 'lucide-react';
import { Book, BookFormat, LibrarySortBy } from '../types';
import { useAppStore } from '../store/useAppStore';
import { importBookFile } from '../lib/importBook';
import { db } from '../lib/db';
import { BookCover } from '../components/BookCover';
import { BookActionsSheet } from '../components/BookActionsSheet';

type LibraryTab = 'reading' | 'all' | 'collections';

const FORMAT_FILTERS: (BookFormat | 'all')[] = [
  'all',
  'epub',
  'mobi',
  'azw3',
  'pdf',
  'fb2',
  'cbz',
];

const SORT_LABELS: Record<LibrarySortBy, string> = {
  recent: 'Recent',
  title: 'Title',
  author: 'Author',
  progress: 'Progress',
};

export const LibraryScreen: React.FC = () => {
  const {
    books,
    collections,
    libraryPrefs,
    openBook,
    addBook,
    toggleBookFinished,
    removeBook,
    toggleBookInCollection,
    createCollection,
    deleteCollection,
    updateLibraryPrefs,
    setActiveTab,
  } = useAppStore();

  const [subTab, setSubTab] = useState<LibraryTab>('reading');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [actionBookId, setActionBookId] = useState<string | null>(null);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const pointerStartPosRef = useRef<{ x: number; y: number } | null>(null);

  const actionBook = useMemo(
    () => books.find((b) => b.id === actionBookId) ?? null,
    [books, actionBookId]
  );

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setImportError(null);
    setImporting(true);
    try {
      for (let i = 0; i < files.length; i++) {
        const book = await importBookFile(files[i]);
        addBook(book);
      }
    } catch (err) {
      console.error('Import failed', err);
      setImportError(
        err instanceof Error ? err.message : 'Could not import that file.'
      );
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleRemoveBook = async (bookId: string) => {
    try {
      await db.files.delete(bookId);
      await db.readingState.delete(bookId);
    } catch {
      /* best effort */
    }
    removeBook(bookId);
  };

  const filteredBooks = useMemo(() => {
    let list = [...books];

    if (subTab === 'reading') {
      // "Reading Now" = unfinished books that were opened at least once.
      // Opening bumps `lastReadAt` past `addedAt` (see openBook and every
      // updateBookProgress), which is the reliable signal: the first page of
      // a large book can legitimately be 0% (cover/title pages) or round to
      // 0% in the store, and neither should hide a book the user is reading.
      // The fallback below shows a few unopened books until anything is started.
      list = list.filter(
        (b) =>
          !b.finished &&
          (b.progress > 0 || b.lastReadAt > b.addedAt || b.location !== undefined)
      );
      if (list.length === 0) {
        list = books.filter((b) => !b.finished).slice(0, 4);
      }
    } else if (subTab === 'collections' && selectedCollectionId) {
      list = list.filter((b) => b.collectionIds.includes(selectedCollectionId));
    }

    if (libraryPrefs.formatFilter !== 'all') {
      list = list.filter((b) => b.format === libraryPrefs.formatFilter);
    }

    list.sort((a, b) => {
      switch (libraryPrefs.sortBy) {
        case 'title':
          return a.title.localeCompare(b.title);
        case 'author':
          return a.author.localeCompare(b.author);
        case 'progress':
          return b.progress - a.progress;
        case 'recent':
        default:
          return b.lastReadAt - a.lastReadAt;
      }
    });

    return list;
  }, [books, subTab, selectedCollectionId, libraryPrefs]);

  const startLongPress = (bookId: string, e: React.PointerEvent) => {
    longPressTriggeredRef.current = false;
    pointerStartPosRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setActionBookId(bookId);
    }, 480);
  };

  const moveLongPress = (e: React.PointerEvent) => {
    if (!pointerStartPosRef.current || longPressTimerRef.current === null) return;
    const dist = Math.hypot(
      e.clientX - pointerStartPosRef.current.x,
      e.clientY - pointerStartPosRef.current.y
    );
    if (dist > 10) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleCardClick = (book: Book) => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    openBook(book.id);
  };

  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCollectionName.trim()) return;
    createCollection(newCollectionName);
    setNewCollectionName('');
  };

  const activeCollection = collections.find((c) => c.id === selectedCollectionId) ?? null;

  return (
    <div className="min-h-full bg-stone-50 dark:bg-zinc-950 text-stone-900 dark:text-stone-100 pb-24">
      {/* Hidden file picker for adding books */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".epub,.mobi,.azw3,.pdf,.fb2,.cbz"
        onChange={handleImportFiles}
        className="hidden"
      />

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 bg-stone-50/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-stone-200/70 dark:border-zinc-800/70 pt-safe">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <h1
            className="text-2xl font-bold tracking-tight whitespace-nowrap shrink-0"
            style={{ fontFamily: "'Literata', Georgia, serif" }}
          >
            Library
          </h1>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('search')}
              aria-label="Search library"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-stone-700 dark:text-zinc-300 active:bg-stone-200/70 dark:active:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 rounded-full bg-stone-900 dark:bg-stone-100 text-white dark:text-zinc-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.97] transition-transform cursor-pointer disabled:opacity-60"
            >
              {importing ? (
                <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>{importing ? 'Adding…' : 'Add Book'}</span>
            </button>
          </div>
        </div>

        {/* Sub-tabs: Reading Now | All Books | Collections */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pb-2.5">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-zinc-900">
            {(
              [
                { id: 'reading', label: 'Reading Now' },
                { id: 'all', label: 'All Books' },
                { id: 'collections', label: 'Collections' },
              ] as { id: LibraryTab; label: string }[]
            ).map((t) => {
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSubTab(t.id);
                    if (t.id !== 'collections') setSelectedCollectionId(null);
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-medium whitespace-nowrap transition-all duration-200 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-zinc-800 text-stone-950 dark:text-white shadow-xs'
                      : 'text-stone-600 dark:text-zinc-400'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 space-y-4">
        {importError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3"
          >
            <p className="text-sm text-red-700 dark:text-red-300">{importError}</p>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setImportError(null)}
              className="min-h-[44px] min-w-[44px] -my-2 -mr-2 flex items-center justify-center text-red-500 cursor-pointer"
            >
              ×
            </button>
          </div>
        )}
        {/* Collections landing list when Collections tab is active without a selected collection */}
        {subTab === 'collections' && !selectedCollectionId ? (
          <div className="space-y-4">
            <form onSubmit={handleCreateCollection} className="flex items-center gap-2">
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="Create a new collection..."
                className="flex-1 h-11 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-stone-400"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-zinc-950 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Create
              </button>
            </form>

            {collections.length === 0 ? (
              <div className="py-16 text-center text-sm text-stone-500 dark:text-zinc-400">
                No collections yet. Create one above or long-press any book.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {collections.map((col) => {
                  const count = books.filter((b) => b.collectionIds.includes(col.id)).length;
                  return (
                    <div
                      key={col.id}
                      className="rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 p-4 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedCollectionId(col.id)}
                        className="flex-1 min-h-[44px] flex items-center gap-3 text-left cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-xl bg-stone-100 dark:bg-zinc-800 flex items-center justify-center text-stone-600 dark:text-zinc-300 shrink-0">
                          <FolderOpen className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">{col.name}</div>
                          <div className="text-xs text-stone-500 dark:text-zinc-400 tabular-nums">
                            {count} {count === 1 ? 'book' : 'books'}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCollection(col.id)}
                        className="min-h-[40px] px-2.5 text-xs font-medium text-stone-400 active:text-red-500 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Collection breadcrumb if inside a collection */}
            {subTab === 'collections' && activeCollection && (
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedCollectionId(null)}
                  className="min-h-[40px] text-xs font-medium text-stone-600 dark:text-sky-400 cursor-pointer"
                >
                  ← All Collections
                </button>
                <span className="text-sm font-semibold">{activeCollection.name}</span>
              </div>
            )}

            {/* Filter & Sort Controls Bar */}
            <div className="flex items-center justify-between gap-2">
              {/* Format Filter Scroller */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {FORMAT_FILTERS.map((fmt) => {
                  const active = libraryPrefs.formatFilter === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => updateLibraryPrefs({ formatFilter: fmt })}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium uppercase tracking-wide whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-zinc-950'
                          : 'bg-stone-200/70 dark:bg-zinc-900 text-stone-600 dark:text-zinc-400'
                      }`}
                    >
                      {fmt === 'all' ? 'All' : fmt}
                    </button>
                  );
                })}
              </div>

              {/* Sort & Grid/List Toggle */}
              <div className="flex items-center gap-1 shrink-0 relative">
                <button
                  type="button"
                  onClick={() => setShowSortMenu((v) => !v)}
                  className="min-h-[40px] px-2.5 rounded-xl bg-stone-200/70 dark:bg-zinc-900 flex items-center gap-1.5 text-xs font-medium text-stone-700 dark:text-zinc-300 cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{SORT_LABELS[libraryPrefs.sortBy]}</span>
                </button>

                {showSortMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setShowSortMenu(false)}
                    />
                    <div className="absolute right-11 top-11 z-30 w-36 rounded-2xl bg-white dark:bg-zinc-900 shadow-xl border border-stone-200 dark:border-zinc-800 py-1.5">
                      {(Object.keys(SORT_LABELS) as LibrarySortBy[]).map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            updateLibraryPrefs({ sortBy: key });
                            setShowSortMenu(false);
                          }}
                          className={`w-full min-h-[40px] px-3.5 text-left text-xs font-medium flex items-center justify-between cursor-pointer ${
                            libraryPrefs.sortBy === key
                              ? 'text-stone-950 dark:text-sky-400 font-semibold'
                              : 'text-stone-600 dark:text-zinc-300'
                          }`}
                        >
                          <span>{SORT_LABELS[key]}</span>
                          {libraryPrefs.sortBy === key && <span>•</span>}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <button
                  type="button"
                  aria-label={
                    libraryPrefs.viewMode === 'grid'
                      ? 'Switch to list view'
                      : 'Switch to grid view'
                  }
                  onClick={() =>
                    updateLibraryPrefs({
                      viewMode: libraryPrefs.viewMode === 'grid' ? 'list' : 'grid',
                    })
                  }
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-stone-200/70 dark:bg-zinc-900 flex items-center justify-center text-stone-700 dark:text-zinc-300 cursor-pointer"
                >
                  {libraryPrefs.viewMode === 'grid' ? (
                    <ListIcon className="w-4 h-4" />
                  ) : (
                    <LayoutGrid className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Book Grid / List */}
            {filteredBooks.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <p className="text-sm font-medium text-stone-700 dark:text-zinc-300">
                  No books match this filter
                </p>
                <p className="text-xs text-stone-500 dark:text-zinc-500">
                  Try choosing “All” formats or add a new book file.
                </p>
              </div>
            ) : libraryPrefs.viewMode === 'grid' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 gap-y-6 pt-1">
                {filteredBooks.map((book) => (
                  <div
                    key={book.id}
                    onPointerDown={(e) => startLongPress(book.id, e)}
                    onPointerMove={moveLongPress}
                    onPointerUp={cancelLongPress}
                    onPointerCancel={cancelLongPress}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setActionBookId(book.id);
                    }}
                    className="group flex flex-col select-none"
                  >
                    <button
                      type="button"
                      onClick={() => handleCardClick(book)}
                      className="text-left focus:outline-none active:scale-[0.98] transition-transform duration-150 cursor-pointer"
                    >
                      <BookCover book={book} size="md" />
                    </button>

                    <div className="mt-2.5 flex items-start justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => handleCardClick(book)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <h3 className="text-[13.5px] font-semibold leading-snug text-stone-900 dark:text-stone-100 line-clamp-2">
                          {book.title}
                        </h3>
                        <p className="text-xs text-stone-500 dark:text-zinc-400 truncate mt-0.5">
                          {book.author}
                        </p>
                      </button>

                      <button
                        type="button"
                        aria-label={`More options for ${book.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActionBookId(book.id);
                        }}
                        className="min-h-[36px] min-w-[32px] -mr-1.5 flex items-center justify-center text-stone-400 dark:text-zinc-500 cursor-pointer"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Minimal Progress Bar */}
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex-1 h-1 rounded-full bg-stone-200 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-stone-800 dark:bg-stone-200 transition-all duration-300"
                          style={{ width: `${book.progress}%` }}
                        />
                      </div>
                      <span className="text-[10.5px] text-stone-500 dark:text-zinc-400 tabular-nums shrink-0">
                        {Math.round(book.progress)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-stone-200/80 dark:divide-zinc-800/80">
                {filteredBooks.map((book) => (
                  <div
                    key={book.id}
                    onPointerDown={(e) => startLongPress(book.id, e)}
                    onPointerMove={moveLongPress}
                    onPointerUp={cancelLongPress}
                    onPointerCancel={cancelLongPress}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setActionBookId(book.id);
                    }}
                    className="py-3 flex items-center gap-3.5 select-none"
                  >
                    <button
                      type="button"
                      onClick={() => handleCardClick(book)}
                      className="w-14 shrink-0 active:scale-[0.97] transition-transform cursor-pointer"
                    >
                      <BookCover book={book} size="sm" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCardClick(book)}
                      className="flex-1 min-w-0 text-left space-y-1 cursor-pointer"
                    >
                      <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {book.title}
                      </h3>
                      <p className="text-xs text-stone-500 dark:text-zinc-400 truncate">
                        {book.author} · {book.format.toUpperCase()}
                      </p>
                      <div className="flex items-center gap-2 pt-0.5 max-w-[220px]">
                        <div className="flex-1 h-1 rounded-full bg-stone-200 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-stone-800 dark:bg-stone-200"
                            style={{ width: `${book.progress}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-stone-500 dark:text-zinc-400 tabular-nums">
                          {Math.round(book.progress)}%
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label={`More options for ${book.title}`}
                      onClick={() => setActionBookId(book.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 dark:text-zinc-500 cursor-pointer"
                    >
                      <MoreHorizontal className="w-5 h-5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      <BookActionsSheet
        book={actionBook}
        collections={collections}
        onToggleCollection={toggleBookInCollection}
        onCreateCollection={createCollection}
        onToggleFinished={toggleBookFinished}
        onRemoveBook={handleRemoveBook}
        onClose={() => setActionBookId(null)}
      />
    </div>
  );
};
