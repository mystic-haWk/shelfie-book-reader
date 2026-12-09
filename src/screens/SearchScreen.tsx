import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { searchInBook, SearchMatch } from '../lib/pagination';
import { BookCover } from '../components/BookCover';

export const SearchScreen: React.FC = () => {
  const { books, openBook } = useAppStore();
  const [query, setQuery] = useState('');

  const { matchingBooks, passageMatches } = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (trimmed.length < 2) {
      return { matchingBooks: [], passageMatches: [] as SearchMatch[] };
    }

    const titleMatches = books.filter(
      (b) =>
        b.title.toLowerCase().includes(trimmed) ||
        b.author.toLowerCase().includes(trimmed)
    );

    const passages: SearchMatch[] = [];
    for (const book of books) {
      const hits = searchInBook(book, query);
      passages.push(...hits.slice(0, 6));
      if (passages.length >= 40) break;
    }

    return { matchingBooks: titleMatches, passageMatches: passages };
  }, [books, query]);

  return (
    <div className="min-h-full bg-stone-50 dark:bg-zinc-950 text-stone-900 dark:text-stone-100 pb-24">
      <header className="sticky top-0 z-20 bg-stone-50/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-stone-200/70 dark:border-zinc-800/70 pt-safe">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 space-y-3">
          <h1
            className="text-2xl font-bold tracking-tight"
            style={{ fontFamily: "'Literata', Georgia, serif" }}
          >
            Search
          </h1>

          <div className="flex items-center gap-2 bg-stone-200/70 dark:bg-zinc-900 rounded-2xl px-3.5 h-11">
            <Search className="w-4 h-4 text-stone-400 shrink-0" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, authors, or passages..."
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
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        {query.trim().length < 2 ? (
          <div className="py-16 text-center space-y-1.5">
            <p className="text-sm font-medium text-stone-700 dark:text-zinc-300">
              Search across your entire library
            </p>
            <p className="text-xs text-stone-500 dark:text-zinc-500">
              Find books by title, author, or any phrase inside a chapter.
            </p>
          </div>
        ) : matchingBooks.length === 0 && passageMatches.length === 0 ? (
          <div className="py-16 text-center text-sm text-stone-500 dark:text-zinc-400">
            No matches found for “{query}”.
          </div>
        ) : (
          <>
            {matchingBooks.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                  Books
                </h2>
                <div className="divide-y divide-stone-200/80 dark:divide-zinc-800/80 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 px-3.5">
                  {matchingBooks.map((book) => (
                    <button
                      key={book.id}
                      type="button"
                      onClick={() => openBook(book.id)}
                      className="w-full py-3 flex items-center gap-3.5 text-left cursor-pointer"
                    >
                      <div className="w-11 shrink-0">
                        <BookCover book={book} size="sm" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate">{book.title}</div>
                        <div className="text-xs text-stone-500 dark:text-zinc-400 truncate">
                          {book.author} · {book.format.toUpperCase()}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {passageMatches.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                  Passages
                </h2>
                <div className="divide-y divide-stone-200/80 dark:divide-zinc-800/80 rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 px-4">
                  {passageMatches.map((m, idx) => (
                    <button
                      key={`${m.bookId}-${m.chapterIndex}-${m.paragraphIndex}-${idx}`}
                      type="button"
                      onClick={() =>
                        openBook(m.bookId, {
                          chapterIndex: m.chapterIndex,
                          paragraphIndex: m.paragraphIndex,
                          highlightQuery: query.trim(),
                          nonce: Date.now(),
                        })
                      }
                      className="w-full py-3.5 text-left space-y-1 cursor-pointer"
                    >
                      <div className="text-xs font-medium text-stone-500 dark:text-zinc-400 truncate">
                        {m.bookTitle} · {m.chapterTitle}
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
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
};
