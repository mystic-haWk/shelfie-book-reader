import React, { useState } from 'react';
import { Bookmark as BookmarkIcon, Highlighter, List, Trash2, X } from 'lucide-react';
import { Book, Bookmark, Highlight, JumpTarget } from '../types';
import { HIGHLIGHT_COLORS } from '../lib/themes';

interface ContentsSheetProps {
  open: boolean;
  book: Book;
  currentChapterIndex: number;
  bookmarks: Bookmark[];
  highlights: Highlight[];
  engineToc?: unknown[] | null;
  onJump: (target: JumpTarget) => void;
  onRemoveBookmark: (id: string) => void;
  onRemoveHighlight: (id: string) => void;
  onEditHighlightNote: (id: string, note: string) => void;
  onClose: () => void;
}

interface FlatTocItem {
  label: string;
  href: string;
  depth: number;
}

function flattenToc(items: unknown[] | undefined, depth = 0): FlatTocItem[] {
  if (!items) return [];
  const out: FlatTocItem[] = [];
  for (const it of items as any[]) {
    const label = typeof it?.label === 'string' ? it.label : it?.label?.en ?? 'Chapter';
    const href = typeof it?.href === 'string' ? it.href : '';
    out.push({ label, href, depth });
    if (Array.isArray(it?.subitems)) out.push(...flattenToc(it.subitems, depth + 1));
  }
  return out;
}

type ContentsTab = 'toc' | 'bookmarks' | 'highlights';

export const ContentsSheet: React.FC<ContentsSheetProps> = ({
  open,
  book,
  currentChapterIndex,
  bookmarks,
  highlights,
  engineToc,
  onJump,
  onRemoveBookmark,
  onRemoveHighlight,
  onEditHighlightNote,
  onClose,
}) => {
  const [tab, setTab] = useState<ContentsTab>('toc');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  if (!open) return null;

  const bookBookmarks = bookmarks.filter((b) => b.bookId === book.id);
  const bookHighlights = highlights.filter((h) => h.bookId === book.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Book Contents"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-t-3xl bg-white dark:bg-zinc-900 text-stone-900 dark:text-stone-100 shadow-2xl border-t border-stone-200/80 dark:border-zinc-800 h-[76vh] flex flex-col pb-safe"
      >
        <div className="px-5 pt-2.5 pb-3 border-b border-stone-200/70 dark:border-zinc-800 shrink-0">
          <div className="w-10 h-1 rounded-full bg-stone-300 dark:bg-zinc-700 mx-auto mb-2.5" />
          <div className="flex items-center justify-between mb-3">
            <div className="min-w-0 pr-2">
              <h2 className="text-base font-semibold tracking-tight truncate">{book.title}</h2>
              <p className="text-xs text-stone-500 dark:text-zinc-400 truncate">{book.author}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close contents"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-stone-500 dark:text-zinc-400 active:bg-stone-100 dark:active:bg-zinc-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => setTab('toc')}
              className={`min-h-[40px] rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === 'toc'
                  ? 'bg-white dark:bg-zinc-900 text-stone-950 dark:text-white shadow-xs'
                  : 'text-stone-500 dark:text-zinc-400'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Contents
            </button>
            <button
              type="button"
              onClick={() => setTab('bookmarks')}
              className={`min-h-[40px] rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === 'bookmarks'
                  ? 'bg-white dark:bg-zinc-900 text-stone-950 dark:text-white shadow-xs'
                  : 'text-stone-500 dark:text-zinc-400'
              }`}
            >
              <BookmarkIcon className="w-3.5 h-3.5" />
              Bookmarks ({bookBookmarks.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('highlights')}
              className={`min-h-[40px] rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === 'highlights'
                  ? 'bg-white dark:bg-zinc-900 text-stone-950 dark:text-white shadow-xs'
                  : 'text-stone-500 dark:text-zinc-400'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              Notes ({bookHighlights.length})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3">
          {tab === 'toc' && (
            book.source === 'file' ? (
              <div className="divide-y divide-stone-100 dark:divide-zinc-800/80">
                {flattenToc((engineToc as any) ?? book.toc).length === 0 ? (
                  <div className="py-14 text-center text-sm text-stone-400 dark:text-zinc-500">
                    No table of contents in this book.
                  </div>
                ) : (
                  flattenToc((engineToc as any) ?? book.toc).map((item, idx) => (
                    <button
                      key={`${item.href}-${idx}`}
                      type="button"
                      onClick={() => {
                        onJump({
                          chapterIndex: currentChapterIndex,
                          href: item.href,
                          nonce: Date.now(),
                        });
                        onClose();
                      }}
                      className="w-full min-h-[52px] py-3 flex items-center justify-between gap-3 text-left active:bg-stone-50 dark:active:bg-zinc-800/50 transition-colors cursor-pointer"
                      style={{ paddingLeft: `${item.depth * 16}px` }}
                    >
                      <span className="text-sm leading-snug font-normal text-stone-700 dark:text-zinc-300">
                        {item.label}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-zinc-800/80">
                {book.chapters.map((chapter, idx) => {
                  const isCurrent = idx === currentChapterIndex;
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      onClick={() => {
                        onJump({
                          chapterIndex: idx,
                          pageInChapter: 0,
                          nonce: Date.now(),
                        });
                        onClose();
                      }}
                      className="w-full min-h-[52px] py-3 flex items-center justify-between gap-3 text-left active:bg-stone-50 dark:active:bg-zinc-800/50 transition-colors cursor-pointer"
                    >
                      <span
                        className={`text-sm leading-snug ${
                          isCurrent
                            ? 'font-semibold text-stone-950 dark:text-sky-400'
                            : 'font-normal text-stone-700 dark:text-zinc-300'
                        }`}
                      >
                        {chapter.title}
                      </span>
                      {isCurrent && (
                        <span className="text-[11px] font-medium text-stone-500 dark:text-sky-400 shrink-0">
                          Current
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )
          )}

          {tab === 'bookmarks' && (
            <div>
              {bookBookmarks.length === 0 ? (
                <div className="py-14 text-center space-y-1.5">
                  <p className="text-sm font-medium text-stone-700 dark:text-zinc-300">
                    No bookmarks yet
                  </p>
                  <p className="text-xs text-stone-500 dark:text-zinc-500">
                    Tap the bookmark icon in the reader bar to save your place.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-stone-100 dark:divide-zinc-800/80">
                  {bookBookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="py-3 flex items-start justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onJump({
                            chapterIndex: bm.chapterIndex,
                            pageInChapter: bm.pageInChapter,
                            cfi: bm.cfi,
                            nonce: Date.now(),
                          });
                          onClose();
                        }}
                        className="flex-1 text-left min-h-[44px] cursor-pointer"
                      >
                        <div className="text-sm font-medium text-stone-900 dark:text-stone-100">
                          {bm.label}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5 line-clamp-2">
                          {bm.excerpt}
                        </div>
                        <div className="text-[11px] text-stone-400 dark:text-zinc-500 mt-1 tabular-nums">
                          Page {bm.pageInChapter + 1} · {new Date(bm.createdAt).toLocaleDateString()}
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label="Delete bookmark"
                        onClick={() => onRemoveBookmark(bm.id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'highlights' && (
            <div>
              {bookHighlights.length === 0 ? (
                <div className="py-14 text-center space-y-1.5">
                  <p className="text-sm font-medium text-stone-700 dark:text-zinc-300">
                    No highlights or notes
                  </p>
                  <p className="text-xs text-stone-500 dark:text-zinc-500">
                    Press and drag across any passage while reading to highlight or annotate.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 py-2">
                  {bookHighlights.map((hl) => {
                    const colorSpec = HIGHLIGHT_COLORS[hl.color];
                    const chapter = book.chapters[hl.chapterIndex];
                    const isEditing = editingNoteId === hl.id;

                    return (
                      <div
                        key={hl.id}
                        className="rounded-2xl p-3.5 bg-stone-50 dark:bg-zinc-800/60 border border-stone-200/70 dark:border-zinc-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: colorSpec.swatch }}
                            />
                            <span className="text-[11px] font-medium text-stone-500 dark:text-zinc-400 truncate">
                              {chapter?.title ?? 'Chapter'}
                            </span>
                          </div>
                          <button
                            type="button"
                            aria-label="Delete highlight"
                            onClick={() => onRemoveHighlight(hl.id)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-stone-400 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onJump({
                              chapterIndex: hl.chapterIndex,
                              paragraphIndex: hl.paragraphIndex,
                              cfi: hl.cfi,
                              nonce: Date.now(),
                            });
                            onClose();
                          }}
                          className="w-full text-left text-sm leading-relaxed text-stone-900 dark:text-stone-100 cursor-pointer"
                          style={{ fontFamily: "'Literata', Georgia, serif" }}
                        >
                          “{hl.text}”
                        </button>

                        {isEditing ? (
                          <div className="space-y-2 pt-1">
                            <textarea
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              rows={2}
                              placeholder="Write your note..."
                              className="w-full rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-stone-400"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingNoteId(null)}
                                className="px-3 py-1.5 text-xs font-medium text-stone-500 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onEditHighlightNote(hl.id, noteDraft);
                                  setEditingNoteId(null);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-zinc-900 text-xs font-medium cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            {hl.note ? (
                              <p className="text-xs text-stone-600 dark:text-zinc-300 italic">
                                {hl.note}
                              </p>
                            ) : (
                              <span className="text-[11px] text-stone-400 dark:text-zinc-500">
                                No note
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(hl.id);
                                setNoteDraft(hl.note ?? '');
                              }}
                              className="text-xs font-medium text-stone-700 dark:text-sky-400 py-1 px-2 cursor-pointer"
                            >
                              {hl.note ? 'Edit note' : 'Add note'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
