import React, { useState } from 'react';
import {
  BookOpenCheck,
  Copy,
  MessageSquarePlus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { Highlight, HighlightColor, TextSelectionEvent } from '../types';
import { HIGHLIGHT_COLORS } from '../lib/themes';

interface TextSelectionMenuProps {
  selection: TextSelectionEvent | null;
  activeHighlight: Highlight | null;
  onHighlight: (color: HighlightColor, note?: string) => void;
  onUpdateHighlightColor: (id: string, color: HighlightColor) => void;
  onUpdateHighlightNote: (id: string, note: string) => void;
  onRemoveHighlight: (id: string) => void;
  onClose: () => void;
}

const COLORS: HighlightColor[] = ['yellow', 'green', 'blue', 'pink'];

export const TextSelectionMenu: React.FC<TextSelectionMenuProps> = ({
  selection,
  activeHighlight,
  onHighlight,
  onUpdateHighlightColor,
  onUpdateHighlightNote,
  onRemoveHighlight,
  onClose,
}) => {
  const [noteMode, setNoteMode] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [dictionaryWord, setDictionaryWord] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  if (!selection && !activeHighlight) return null;

  const targetText = activeHighlight ? activeHighlight.text : selection?.text ?? '';

  const showFeedback = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 1600);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(targetText);
      showFeedback('Copied to clipboard');
    } catch {
      showFeedback('Copy unavailable');
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text: `“${targetText}”` });
        onClose();
        return;
      } catch {
        // Fallback to clipboard copy below
      }
    }
    await handleCopy();
  };

  const handleLookup = () => {
    const firstWord = targetText
      .replace(/[^\p{L}\p{N}-]+/gu, ' ')
      .trim()
      .split(/\s+/)[0];
    setDictionaryWord(firstWord || targetText.slice(0, 24));
  };

  const handleOpenNote = () => {
    setNoteText(activeHighlight?.note ?? '');
    setNoteMode(true);
  };

  const handleSaveNote = () => {
    if (activeHighlight) {
      onUpdateHighlightNote(activeHighlight.id, noteText);
      setNoteMode(false);
      onClose();
    } else {
      onHighlight('yellow', noteText);
      setNoteMode(false);
      onClose();
    }
  };

  return (
    <>
      <div className="fixed inset-x-0 bottom-4 z-50 px-4 flex justify-center pointer-events-none pb-safe">
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-md rounded-2xl bg-white/96 dark:bg-zinc-900/96 backdrop-blur-xl text-stone-900 dark:text-stone-100 shadow-2xl border border-stone-200/90 dark:border-zinc-700/80 p-3 space-y-2.5"
        >
          {/* Header with excerpt + close */}
          <div className="flex items-center justify-between gap-2 px-1">
            <p className="text-xs text-stone-500 dark:text-zinc-400 truncate">
              “{targetText}”
            </p>
            <button
              type="button"
              onClick={() => {
                setNoteMode(false);
                setDictionaryWord(null);
                onClose();
              }}
              aria-label="Dismiss selection menu"
              className="min-h-[36px] min-w-[36px] -mr-1 flex items-center justify-center rounded-full text-stone-400 active:bg-stone-100 dark:active:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Color Swatches */}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5">
              {COLORS.map((c) => {
                const isSelected = activeHighlight?.color === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Highlight ${c}`}
                    onClick={() => {
                      if (activeHighlight) {
                        onUpdateHighlightColor(activeHighlight.id, c);
                      } else {
                        onHighlight(c);
                        onClose();
                      }
                    }}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-transform active:scale-90 cursor-pointer ${
                      isSelected ? 'ring-2 ring-offset-2 ring-stone-900 dark:ring-white' : ''
                    }`}
                    style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
                  />
                );
              })}
            </div>

            {activeHighlight && (
              <button
                type="button"
                onClick={() => {
                  onRemoveHighlight(activeHighlight.id);
                  onClose();
                }}
                aria-label="Remove highlight"
                className="min-h-[40px] px-3 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>

          {/* Action Row */}
          {!noteMode ? (
            <div className="grid grid-cols-4 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={handleOpenNote}
                className="min-h-[44px] rounded-xl bg-stone-100 dark:bg-zinc-800 flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer active:scale-95 transition-transform"
              >
                <MessageSquarePlus className="w-4 h-4" />
                <span>{activeHighlight?.note ? 'Edit Note' : 'Note'}</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[44px] rounded-xl bg-stone-100 dark:bg-zinc-800 flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer active:scale-95 transition-transform"
              >
                <Copy className="w-4 h-4" />
                <span>Copy</span>
              </button>
              <button
                type="button"
                onClick={handleLookup}
                className="min-h-[44px] rounded-xl bg-stone-100 dark:bg-zinc-800 flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer active:scale-95 transition-transform"
              >
                <BookOpenCheck className="w-4 h-4" />
                <span>Look Up</span>
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="min-h-[44px] rounded-xl bg-stone-100 dark:bg-zinc-800 flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer active:scale-95 transition-transform"
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                rows={2}
                autoFocus
                placeholder="Add a personal note to this passage..."
                className="w-full rounded-xl bg-stone-100 dark:bg-zinc-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stone-400"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNoteMode(false)}
                  className="min-h-[40px] px-3 text-xs font-medium text-stone-500 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="min-h-[40px] px-4 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
                >
                  Save Note
                </button>
              </div>
            </div>
          )}

          {toast && (
            <div className="text-center text-xs font-medium text-stone-600 dark:text-sky-400 pt-0.5">
              {toast}
            </div>
          )}
        </div>
      </div>

      {/* Dictionary Lookup Sheet (Offline Placeholder) */}
      {dictionaryWord && (
        <div
          className="fixed inset-0 z-60 flex items-end justify-center bg-black/30 backdrop-blur-[1px]"
          onClick={() => setDictionaryWord(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-3xl bg-white dark:bg-zinc-900 text-stone-900 dark:text-stone-100 p-5 pb-safe shadow-2xl border-t border-stone-200 dark:border-zinc-800 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3
                  className="text-xl font-semibold"
                  style={{ fontFamily: "'Literata', Georgia, serif" }}
                >
                  {dictionaryWord}
                </h3>
                <p className="text-xs text-stone-500 dark:text-zinc-400">
                  Dictionary Lookup Preview
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDictionaryWord(null)}
                aria-label="Close dictionary"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-stone-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-stone-700 dark:text-zinc-300">
              Offline lexical lookup placeholder for “{dictionaryWord}”.
            </p>
            <p className="text-xs text-stone-500 dark:text-zinc-400 leading-relaxed">
              TODO(engine): Connect a bundled StarDict / SQLite dictionary database or
              Android system text-process intent when wrapped with Capacitor.
            </p>
          </div>
        </div>
      )}
    </>
  );
};
