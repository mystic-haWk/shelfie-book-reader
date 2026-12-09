import React from 'react';
import { Book } from '../types';

interface BookCoverProps {
  book: Book;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const BookCover: React.FC<BookCoverProps> = ({
  book,
  size = 'md',
  className = '',
}) => {
  const [c1, c2] = book.coverGradient;
  const badgeClass =
    size === 'sm'
      ? 'top-1 right-1 px-1 py-0.5 text-[8.5px]'
      : 'top-2 right-2 px-1.5 py-0.5 text-[10px]';

  if (book.coverImage) {
    return (
      <div
        className={`relative overflow-hidden rounded-lg shadow-sm bg-stone-200 dark:bg-stone-800 aspect-[2/3] ${className}`}
      >
        <img
          src={book.coverImage}
          alt={book.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <span
          className={`absolute font-semibold uppercase tracking-wide rounded bg-black/55 text-white backdrop-blur-xs ${badgeClass}`}
        >
          {book.format}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-lg aspect-[2/3] select-none shadow-[0_6px_18px_rgba(0,0,0,0.14)] ${className}`}
      style={{
        background: `linear-gradient(150deg, ${c1} 0%, ${c2} 100%)`,
      }}
    >
      {/* Subtle spine crease lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-black/25 via-white/10 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/15 rounded-lg"
      />

      <span
        className={`absolute z-10 font-semibold uppercase tracking-wide rounded bg-black/30 text-white/95 backdrop-blur-xs ${badgeClass}`}
      >
        {book.format}
      </span>
    </div>
  );
};
