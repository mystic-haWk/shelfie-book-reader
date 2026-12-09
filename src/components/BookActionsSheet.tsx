import React, { useState } from 'react';
import { Check, CheckCircle2, FolderPlus, Plus, Trash2, X } from 'lucide-react';
import { Book, Collection } from '../types';
import { BookCover } from './BookCover';

interface BookActionsSheetProps {
  book: Book | null;
  collections: Collection[];
  onToggleCollection: (bookId: string, collectionId: string) => void;
  onCreateCollection: (name: string) => Collection;
  onToggleFinished: (bookId: string) => void;
  onRemoveBook: (bookId: string) => void;
  onClose: () => void;
}

export const BookActionsSheet: React.FC<BookActionsSheetProps> = ({
  book,
  collections,
  onToggleCollection,
  onCreateCollection,
  onToggleFinished,
  onRemoveBook,
  onClose,
}) => {
  const [showCollections, setShowCollections] = useState(false);
  const [newColName, setNewColName] = useState('');

  if (!book) return null;

  const handleCreateAndAssign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    const created = onCreateCollection(newColName);
    if (!book.collectionIds.includes(created.id)) {
      onToggleCollection(book.id, created.id);
    }
    setNewColName('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 backdrop-blur-[1px]"
      onClick={() => {
        setShowCollections(false);
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={`Actions for ${book.title}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-t-3xl bg-white dark:bg-zinc-900 text-stone-900 dark:text-stone-100 shadow-2xl border-t border-stone-200 dark:border-zinc-800 p-5 pb-safe space-y-4"
      >
        <div className="w-10 h-1 rounded-full bg-stone-300 dark:bg-zinc-700 mx-auto -mt-1" />

        {/* Book summary header */}
        <div className="flex items-center gap-3.5">
          <div className="w-12 shrink-0">
            <BookCover book={book} size="sm" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-semibold truncate">{book.title}</h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400 truncate">
              {book.author} · {book.format.toUpperCase()} · {Math.round(book.progress)}%
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowCollections(false);
              onClose();
            }}
            aria-label="Close book actions"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-stone-400 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!showCollections ? (
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCollections(true)}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-stone-100 dark:bg-zinc-800/80 flex items-center gap-3 text-sm font-medium active:scale-[0.99] transition-transform cursor-pointer"
            >
              <FolderPlus className="w-4 h-4 text-stone-600 dark:text-zinc-300" />
              <span>Add to Collection</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleFinished(book.id);
                onClose();
              }}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-stone-100 dark:bg-zinc-800/80 flex items-center gap-3 text-sm font-medium active:scale-[0.99] transition-transform cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-stone-600 dark:text-zinc-300" />
              <span>{book.finished ? 'Mark as Unfinished' : 'Mark as Finished'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onRemoveBook(book.id);
                onClose();
              }}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center gap-3 text-sm font-medium active:scale-[0.99] transition-transform cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Remove from Library</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                Select Collections
              </span>
              <button
                type="button"
                onClick={() => setShowCollections(false)}
                className="text-xs font-medium text-stone-700 dark:text-sky-400 py-1 px-2 cursor-pointer"
              >
                Back
              </button>
            </div>

            <div className="max-h-44 overflow-y-auto space-y-1.5">
              {collections.map((col) => {
                const included = book.collectionIds.includes(col.id);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => onToggleCollection(book.id, col.id)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-stone-100 dark:bg-zinc-800/80 flex items-center justify-between text-sm font-medium cursor-pointer"
                  >
                    <span>{col.name}</span>
                    {included && <Check className="w-4 h-4 text-stone-900 dark:text-sky-400" />}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleCreateAndAssign} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="New collection name..."
                className="flex-1 h-11 rounded-xl bg-stone-100 dark:bg-zinc-800 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-stone-400"
              />
              <button
                type="submit"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-zinc-950 flex items-center justify-center cursor-pointer"
                aria-label="Create collection"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
