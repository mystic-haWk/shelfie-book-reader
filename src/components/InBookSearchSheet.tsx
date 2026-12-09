import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Book, JumpTarget } from '../types';
import { searchInBook } from '../lib/pagination';

interface InBookSearchSheetProps {
  open: boolean;
  book: Book;
  onJump: (target: JumpTarget) => void;
  onClose: () => void;
}

export const InBookSearchSheet: React.FC<InBookSearchSheetProps> = ({
  open,
  book,
  onJump,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  const matches = useMemo(() => searchInBook(book, query), [book, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Search in book"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-t-3xl bg-white dark:bg-zinc-900 text-stone-900 dark:text-stone-100 shadow-2xl border-t border-stone-200/80 dark:border-zinc-800 h-[78vh] flex flex-col pb-safe"
      >
        <div className="px-5 pt-2.5 pb-3 border-b border-stone-200/70 dark:border-zinc-800 shrink-0 space-y-3">
          <div className="w-10 h-1 rounded-full bg-stone-300 dark:bg-zinc-700 mx-auto" />
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 bg-stone-100 dark:bg-zinc-800 rounded-xl px-3 h-11">
              <Search className="w-4 h-4 text-stone-400 shrink-0" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search in ${book.title}...`}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="p-1 text-stone-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-2 text-sm font-medium text-stone-600 dark:text-zinc-300 cursor-pointer"
            >
              Done
            </button>
          </div>
          {query.trim().length >= 2 && (
            <div className="text-xs text-stone-500 dark:text-zinc-400 tabular-nums">
              {matches.length} {matches.length === 1 ? 'result' : 'results'}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-2">
          {query.trim().length < 2 ? (
            <div className="py-16 text-center text-sm text-stone-400 dark:text-zinc-500">
              Enter at least 2 characters to search this book.
            </div>
          ) : matches.length === 0 ? (
            <div className="py-16 text-center text-sm text-stone-500 dark:text-zinc-400">
              No passages matched “{query}”.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-zinc-800/80">
              {matches.map((m, idx) => (
                <button
                  key={`${m.chapterIndex}-${m.paragraphIndex}-${m.startOffset}-${idx}`}
                  type="button"
                  onClick={() => {
                    onJump({
                      chapterIndex: m.chapterIndex,
                      paragraphIndex: m.paragraphIndex,
                      highlightQuery: query.trim(),
                      nonce: Date.now(),
                    });
                    onClose();
                  }}
                  className="w-full py-3.5 text-left space-y-1 active:bg-stone-50 dark:active:bg-zinc-800/50 cursor-pointer"
                >
                  <div className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                    {m.chapterTitle}
                  </div>
                  <p className="text-sm leading-relaxed text-stone-800 dark:text-zinc-200">
                    <span>{m.before}</span>
                    <mark className="bg-amber-200/80 dark:bg-sky-500/35 text-inherit rounded-xs px-0.5 font-medium">
                      {m.match}
                    </mark>
                    <span>{m.after}</span>
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
