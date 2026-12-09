import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Book, JumpTarget } from '../types';
import { searchInBook } from '../lib/pagination';

interface EngineSearchHit {
  cfi: string;
  excerpt: string;
  tocLabel: string;
}

interface InBookSearchSheetProps {
  open: boolean;
  book: Book;
  engineSearch?: (
    query: string,
    cb: (r: EngineSearchHit) => void
  ) => Promise<void>;
  onJump: (target: JumpTarget) => void;
  onClose: () => void;
}

function splitExcerpt(excerpt: string, query: string): { before: string; match: string; after: string } {
  const idx = excerpt.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return { before: excerpt, match: '', after: '' };
  return {
    before: excerpt.slice(0, idx),
    match: excerpt.slice(idx, idx + query.length),
    after: excerpt.slice(idx + query.length),
  };
}

export const InBookSearchSheet: React.FC<InBookSearchSheetProps> = ({
  open,
  book,
  engineSearch,
  onJump,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [engineHits, setEngineHits] = useState<EngineSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const runRef = useRef(0);

  const textMatches = useMemo(
    () => (book.source === 'file' ? [] : searchInBook(book, query)),
    [book, query]
  );

  const trimmed = query.trim();
  const useEngine = !!engineSearch && book.source === 'file';

  useEffect(() => {
    if (!open) return;
    if (!useEngine || trimmed.length < 2) {
      setEngineHits([]);
      setSearching(false);
      return;
    }
    const run = ++runRef.current;
    setSearching(true);
    const hits: EngineSearchHit[] = [];
    const timer = window.setTimeout(async () => {
      try {
        await engineSearch!(trimmed, (r) => {
          if (runRef.current !== run) return;
          if (hits.length < 200) {
            hits.push(r);
            setEngineHits([...hits]);
          }
        });
      } catch (e) {
        console.error('Engine search failed', e);
      } finally {
        if (runRef.current === run) setSearching(false);
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      runRef.current++;
    };
  }, [open, useEngine, trimmed, engineSearch]);

  if (!open) return null;

  const engineCount = engineHits.length;
  const totalCount = useEngine ? engineCount : textMatches.length;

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
          {trimmed.length >= 2 && (
            <div className="text-xs text-stone-500 dark:text-zinc-400 tabular-nums">
              {searching ? 'Searching…' : `${totalCount} ${totalCount === 1 ? 'result' : 'results'}`}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-2">
          {trimmed.length < 2 ? (
            <div className="py-16 text-center text-sm text-stone-400 dark:text-zinc-500">
              Enter at least 2 characters to search this book.
            </div>
          ) : useEngine ? (
            engineHits.length === 0 && !searching ? (
              <div className="py-16 text-center text-sm text-stone-500 dark:text-zinc-400">
                No passages matched “{query}”.
              </div>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-zinc-800/80">
                {engineHits.map((hit, idx) => {
                  const parts = splitExcerpt(hit.excerpt, trimmed);
                  return (
                    <button
                      key={`${hit.cfi}-${idx}`}
                      type="button"
                      onClick={() => {
                        onJump({
                          chapterIndex: 0,
                          cfi: hit.cfi,
                          highlightQuery: trimmed,
                          nonce: Date.now(),
                        });
                        onClose();
                      }}
                      className="w-full py-3.5 text-left space-y-1 active:bg-stone-50 dark:active:bg-zinc-800/50 cursor-pointer"
                    >
                      <div className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                        {hit.tocLabel}
                      </div>
                      <p className="text-sm leading-relaxed text-stone-800 dark:text-zinc-200">
                        <span>{parts.before}</span>
                        <mark className="bg-amber-200/80 dark:bg-sky-500/35 text-inherit rounded-xs px-0.5 font-medium">
                          {parts.match}
                        </mark>
                        <span>{parts.after}</span>
                      </p>
                    </button>
                  );
                })}
              </div>
            )
          ) : textMatches.length === 0 ? (
            <div className="py-16 text-center text-sm text-stone-500 dark:text-zinc-400">
              No passages matched “{query}”.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-zinc-800/80">
              {textMatches.map((m, idx) => (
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
