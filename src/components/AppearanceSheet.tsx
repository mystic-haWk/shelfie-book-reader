import React from 'react';
import {
  AlignJustify,
  AlignLeft,
  Check,
  Minus,
  Plus,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import { PageAnimation, ReaderSettings, ReadingMode, ReadingTheme } from '../types';
import { FONT_OPTIONS, THEME_PRESETS } from '../lib/themes';

interface AppearanceSheetProps {
  open: boolean;
  settings: ReaderSettings;
  onUpdate: (patch: Partial<ReaderSettings>) => void;
  onClose: () => void;
  /** PDFs are fixed-layout: typography controls don't apply. */
  isPdf?: boolean;
}

export const AppearanceSheet: React.FC<AppearanceSheetProps> = ({
  open,
  settings,
  onUpdate,
  onClose,
  isPdf = false,
}) => {
  if (!open) return null;

  const themeList: { id: ReadingTheme; label: string; bg: string; fg: string }[] = [
    { id: 'light', label: 'Light', bg: THEME_PRESETS.light.background, fg: THEME_PRESETS.light.text },
    { id: 'sepia', label: 'Sepia', bg: THEME_PRESETS.sepia.background, fg: THEME_PRESETS.sepia.text },
    { id: 'dark', label: 'Dark', bg: THEME_PRESETS.dark.background, fg: THEME_PRESETS.dark.text },
    { id: 'amoled', label: 'AMOLED', bg: THEME_PRESETS.amoled.background, fg: THEME_PRESETS.amoled.text },
    {
      id: 'custom',
      label: 'Custom',
      bg: settings.customTheme.background,
      fg: settings.customTheme.text,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 backdrop-blur-[1px] transition-opacity duration-200"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Themes and Appearance"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-t-3xl bg-white/96 dark:bg-zinc-900/96 backdrop-blur-xl text-stone-900 dark:text-stone-100 shadow-2xl border-t border-stone-200/80 dark:border-zinc-800 max-h-[78vh] flex flex-col pb-safe"
      >
        {/* Drag handle & Header */}
        <div className="px-5 pt-2.5 pb-3 border-b border-stone-200/70 dark:border-zinc-800/80 shrink-0">
          <div className="w-10 h-1 rounded-full bg-stone-300 dark:bg-zinc-700 mx-auto mb-2.5" />
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold tracking-tight">Themes &amp; Settings</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close appearance settings"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-stone-500 dark:text-zinc-400 active:bg-stone-100 dark:active:bg-zinc-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable live controls */}
        <div className="overflow-y-auto px-5 py-4 space-y-6">
          {/* Brightness & Keep Screen On */}
          <div className="space-y-3">
            <div className="flex items-center gap-3 bg-stone-100 dark:bg-zinc-800/80 rounded-2xl px-3.5 py-2.5">
              <Sun className="w-4 h-4 text-stone-500 dark:text-zinc-400 shrink-0" />
              <input
                type="range"
                aria-label="Brightness"
                min={0.35}
                max={1}
                step={0.01}
                value={settings.brightness}
                onChange={(e) => onUpdate({ brightness: Number(e.target.value) })}
                className="w-full accent-stone-900 dark:accent-stone-100 cursor-pointer"
              />
              <span className="text-xs tabular-nums text-stone-500 dark:text-zinc-400 w-9 text-right">
                {Math.round(settings.brightness * 100)}%
              </span>
            </div>

            <button
              type="button"
              onClick={() => onUpdate({ keepScreenOn: !settings.keepScreenOn })}
              className="w-full min-h-[44px] flex items-center justify-between px-3.5 py-2 rounded-2xl bg-stone-100 dark:bg-zinc-800/80 cursor-pointer"
            >
              <span className="flex items-center gap-2.5 text-sm font-medium">
                <Smartphone className="w-4 h-4 text-stone-500 dark:text-zinc-400" />
                Keep Screen On
              </span>
              <span
                className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 flex items-center ${
                  settings.keepScreenOn
                    ? 'bg-stone-900 dark:bg-sky-500 justify-end'
                    : 'bg-stone-300 dark:bg-zinc-700 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
              </span>
            </button>
          </div>

          {/* Themes */}
          <div className="space-y-2.5">
            <div className="text-xs font-medium text-stone-500 dark:text-zinc-400">Theme</div>
            <div className="grid grid-cols-5 gap-2">
              {themeList.map((t) => {
                const active = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdate({ theme: t.id })}
                    className={`min-h-[56px] rounded-2xl p-2 flex flex-col items-center justify-center gap-1 border transition-all duration-150 cursor-pointer ${
                      active
                        ? 'border-stone-900 dark:border-sky-400 ring-1 ring-stone-900 dark:ring-sky-400'
                        : 'border-stone-200 dark:border-zinc-700'
                    }`}
                    style={{ backgroundColor: t.bg, color: t.fg }}
                  >
                    <span className="text-sm font-semibold leading-none">Aa</span>
                    <span className="text-[10.5px] font-medium leading-none truncate max-w-full">
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {settings.theme === 'custom' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-stone-100 dark:bg-zinc-800/80 text-xs font-medium cursor-pointer">
                  <span>Background</span>
                  <input
                    type="color"
                    value={settings.customTheme.background}
                    onChange={(e) =>
                      onUpdate({
                        customTheme: { ...settings.customTheme, background: e.target.value },
                      })
                    }
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                </label>
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-stone-100 dark:bg-zinc-800/80 text-xs font-medium cursor-pointer">
                  <span>Text Ink</span>
                  <input
                    type="color"
                    value={settings.customTheme.text}
                    onChange={(e) =>
                      onUpdate({
                        customTheme: { ...settings.customTheme, text: e.target.value },
                      })
                    }
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                </label>
              </div>
            )}
          </div>

          {isPdf && (
            <div className="rounded-2xl bg-stone-100 dark:bg-zinc-800/80 px-3.5 py-3 text-xs leading-relaxed text-stone-600 dark:text-zinc-300">
              PDF pages are fixed-layout, so typeface and spacing controls don't apply.
              Dark themes invert page colors instead.
            </div>
          )}

          {/* Font Family & Size */}
          {!isPdf && (<>
          <div className="space-y-3">
            <div className="text-xs font-medium text-stone-500 dark:text-zinc-400">Typeface</div>
            <div className="grid grid-cols-4 gap-2">
              {FONT_OPTIONS.map((font) => {
                const active = settings.fontFamily === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => onUpdate({ fontFamily: font.id })}
                    className={`min-h-[48px] rounded-xl px-2 py-1.5 flex flex-col items-center justify-center border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-zinc-950 dark:border-stone-100'
                        : 'bg-stone-100 dark:bg-zinc-800/80 border-transparent text-stone-800 dark:text-zinc-200'
                    }`}
                  >
                    <span className="text-xs font-semibold leading-tight">{font.label}</span>
                    <span className="text-[10px] opacity-70 leading-tight">{font.sample}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 bg-stone-100 dark:bg-zinc-800/80 rounded-2xl p-1.5">
              <button
                type="button"
                aria-label="Decrease font size"
                onClick={() =>
                  onUpdate({ fontSize: Math.max(14, settings.fontSize - 1) })
                }
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-zinc-900 shadow-xs active:scale-95 transition-transform cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <div className="flex-1 flex items-center gap-2.5 px-2">
                <input
                  type="range"
                  aria-label="Font size"
                  min={14}
                  max={28}
                  step={1}
                  value={settings.fontSize}
                  onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })}
                  className="w-full accent-stone-900 dark:accent-stone-100 cursor-pointer"
                />
                <span className="text-xs font-medium tabular-nums w-8 text-right">
                  {settings.fontSize}px
                </span>
              </div>
              <button
                type="button"
                aria-label="Increase font size"
                onClick={() =>
                  onUpdate({ fontSize: Math.min(28, settings.fontSize + 1) })
                }
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-zinc-900 shadow-xs active:scale-95 transition-transform cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Spacing & Margins */}
          <div className="space-y-3">
            <div className="text-xs font-medium text-stone-500 dark:text-zinc-400">
              Layout &amp; Spacing
            </div>

            <div className="space-y-2.5 bg-stone-100 dark:bg-zinc-800/80 rounded-2xl p-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium w-28 shrink-0">Line Spacing</span>
                <input
                  type="range"
                  aria-label="Line spacing"
                  min={1.2}
                  max={2.2}
                  step={0.05}
                  value={settings.lineSpacing}
                  onChange={(e) => onUpdate({ lineSpacing: Number(e.target.value) })}
                  className="w-full accent-stone-900 dark:accent-stone-100 cursor-pointer"
                />
                <span className="text-xs tabular-nums w-9 text-right text-stone-500 dark:text-zinc-400">
                  {settings.lineSpacing.toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium w-28 shrink-0">Letter Spacing</span>
                <input
                  type="range"
                  aria-label="Letter spacing"
                  min={-0.02}
                  max={0.12}
                  step={0.01}
                  value={settings.letterSpacing}
                  onChange={(e) => onUpdate({ letterSpacing: Number(e.target.value) })}
                  className="w-full accent-stone-900 dark:accent-stone-100 cursor-pointer"
                />
                <span className="text-xs tabular-nums w-9 text-right text-stone-500 dark:text-zinc-400">
                  {settings.letterSpacing.toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium w-28 shrink-0">Paragraph Gap</span>
                <input
                  type="range"
                  aria-label="Paragraph spacing"
                  min={0.4}
                  max={2.0}
                  step={0.1}
                  value={settings.paragraphSpacing}
                  onChange={(e) => onUpdate({ paragraphSpacing: Number(e.target.value) })}
                  className="w-full accent-stone-900 dark:accent-stone-100 cursor-pointer"
                />
                <span className="text-xs tabular-nums w-9 text-right text-stone-500 dark:text-zinc-400">
                  {settings.paragraphSpacing.toFixed(1)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium w-28 shrink-0">Side Margins</span>
                <input
                  type="range"
                  aria-label="Side margins"
                  min={12}
                  max={44}
                  step={2}
                  value={settings.margins}
                  onChange={(e) => onUpdate({ margins: Number(e.target.value) })}
                  className="w-full accent-stone-900 dark:accent-stone-100 cursor-pointer"
                />
                <span className="text-xs tabular-nums w-9 text-right text-stone-500 dark:text-zinc-400">
                  {settings.margins}px
                </span>
              </div>
            </div>
          </div>

          {/* Alignment & Hyphenation */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex p-1 rounded-2xl bg-stone-100 dark:bg-zinc-800/80">
              <button
                type="button"
                onClick={() => onUpdate({ textAlign: 'left' })}
                className={`flex-1 min-h-[44px] rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  settings.textAlign === 'left'
                    ? 'bg-white dark:bg-zinc-900 shadow-xs text-stone-950 dark:text-white'
                    : 'text-stone-500 dark:text-zinc-400'
                }`}
              >
                <AlignLeft className="w-4 h-4" />
                Left
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ textAlign: 'justify' })}
                className={`flex-1 min-h-[44px] rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  settings.textAlign === 'justify'
                    ? 'bg-white dark:bg-zinc-900 shadow-xs text-stone-950 dark:text-white'
                    : 'text-stone-500 dark:text-zinc-400'
                }`}
              >
                <AlignJustify className="w-4 h-4" />
                Justify
              </button>
            </div>

            <button
              type="button"
              onClick={() => onUpdate({ hyphenation: !settings.hyphenation })}
              className={`min-h-[44px] rounded-2xl px-3.5 flex items-center justify-between text-xs font-medium transition-colors cursor-pointer ${
                settings.hyphenation
                  ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-zinc-950'
                  : 'bg-stone-100 dark:bg-zinc-800/80 text-stone-700 dark:text-zinc-300'
              }`}
            >
              <span>Hyphenation</span>
              {settings.hyphenation && <Check className="w-4 h-4" />}
            </button>
          </div>
          </>)}

          {/* Reading Mode & Page Animation */}
          <div className="space-y-2.5 pb-2">
            <div className="text-xs font-medium text-stone-500 dark:text-zinc-400">
              Reading Mode &amp; Turn Style
            </div>
            <div className="flex p-1 rounded-2xl bg-stone-100 dark:bg-zinc-800/80">
              {(['paginated', 'scroll'] as ReadingMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdate({ readingMode: mode })}
                  className={`flex-1 min-h-[44px] rounded-xl text-xs font-medium capitalize transition-colors cursor-pointer ${
                    settings.readingMode === mode
                      ? 'bg-white dark:bg-zinc-900 shadow-xs text-stone-950 dark:text-white'
                      : 'text-stone-500 dark:text-zinc-400'
                  }`}
                >
                  {mode === 'paginated' ? 'Paginated' : 'Continuous Scroll'}
                </button>
              ))}
            </div>

            {!isPdf && settings.readingMode === 'paginated' && (
              <div className="flex p-1 rounded-2xl bg-stone-100 dark:bg-zinc-800/80">
                {(['slide', 'curl', 'none'] as PageAnimation[]).map((anim) => (
                  <button
                    key={anim}
                    type="button"
                    onClick={() => onUpdate({ pageAnimation: anim })}
                    className={`flex-1 min-h-[44px] rounded-xl text-xs font-medium capitalize transition-colors cursor-pointer ${
                      settings.pageAnimation === anim
                        ? 'bg-white dark:bg-zinc-900 shadow-xs text-stone-950 dark:text-white'
                        : 'text-stone-500 dark:text-zinc-400'
                    }`}
                  >
                    {anim === 'curl' ? 'Page Curl' : anim === 'slide' ? 'Slide' : 'None'}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
