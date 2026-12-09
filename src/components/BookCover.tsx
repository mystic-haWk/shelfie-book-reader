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
          className="absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded bg-black/55 text-white backdrop-blur-xs"
        >
          {book.format}
        </span>
      </div>
    );
  }

  const titleClass =
    size === 'sm'
      ? 'text-[11px] leading-tight'
      : size === 'lg'
        ? 'text-base leading-snug'
        : 'text-[13px] leading-snug';

  const authorClass =
    size === 'sm' ? 'text-[9px]' : size === 'lg' ? 'text-xs' : 'text-[10.5px]';

  return (
    <div
      className={`relative overflow-hidden rounded-lg aspect-[2/3] select-none flex flex-col justify-between p-3 text-white shadow-[0_6px_18px_rgba(0,0,0,0.14)] ${className}`}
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

      <div className="relative z-10 flex items-start justify-between gap-1.5 pl-1">
        <span className="text-[9.5px] font-medium uppercase tracking-wider text-white/75">
          {book.format}
        </span>
        {book.finished && (
          <span className="text-[9.5px] font-medium text-white/90">Done</span>
        )}
      </div>

      <div className="relative z-10 pl-1 space-y-1.5">
        <div
          className={`font-semibold tracking-tight text-white line-clamp-3 ${titleClass}`}
          style={{ fontFamily: "'Literata', Georgia, serif" }}
        >
          {book.title}
        </div>
        <div className={`text-white/75 truncate ${authorClass}`}>
          {book.author}
        </div>
      </div>
    </div>
  );
};
