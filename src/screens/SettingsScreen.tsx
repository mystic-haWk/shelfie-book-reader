import React from 'react';
import {
  LibrarySortBy,
  PageAnimation,
  ReadingMode,
  TapZoneLayout,
  ThemeAutoSwitch,
} from '../types';
import { useAppStore } from '../store/useAppStore';
import { FONT_OPTIONS } from '../lib/themes';

export const SettingsScreen: React.FC = () => {
  const {
    settings,
    libraryPrefs,
    updateSettings,
    updateLibraryPrefs,
    resetSettings,
    restoreSampleLibrary,
  } = useAppStore();

  const tapZoneOptions: { id: TapZoneLayout; title: string; desc: string }[] = [
    { id: 'standard', title: 'Standard', desc: 'Left: Previous · Center: Controls · Right: Next' },
    { id: 'left-handed', title: 'Left-Handed', desc: 'Left: Next · Center: Controls · Right: Previous' },
    { id: 'edges-only', title: 'Edges Only', desc: 'Narrow 15% outer edges turn pages; wide center' },
  ];

  return (
    <div className="min-h-full bg-stone-50 dark:bg-zinc-950 text-stone-900 dark:text-stone-100 pb-24">
      <header className="sticky top-0 z-20 bg-stone-50/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-stone-200/70 dark:border-zinc-800/70 pt-safe">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center">
          <h1
            className="text-2xl font-bold tracking-tight"
            style={{ fontFamily: "'Literata', Georgia, serif" }}
          >
            Settings
          </h1>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        {/* Default Reading Typography */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 px-1">
            Default Reading Settings
          </h2>
          <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 divide-y divide-stone-100 dark:divide-zinc-800">
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between text-sm font-medium">
                <span>Font Family</span>
                <span className="text-xs text-stone-500 dark:text-zinc-400 capitalize">
                  {settings.fontFamily}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {FONT_OPTIONS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => updateSettings({ fontFamily: f.id })}
                    className={`min-h-[40px] rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      settings.fontFamily === f.id
                        ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-zinc-950'
                        : 'bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <span className="text-sm font-medium">Default Font Size</span>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  aria-label="Default font size"
                  min={14}
                  max={28}
                  value={settings.fontSize}
                  onChange={(e) => updateSettings({ fontSize: Number(e.target.value) })}
                  className="w-28 accent-stone-900 dark:accent-stone-100 cursor-pointer"
                />
                <span className="text-xs tabular-nums text-stone-500 dark:text-zinc-400 w-9 text-right">
                  {settings.fontSize}px
                </span>
              </div>
            </div>

            <div className="p-4 flex items-center justify-between gap-3">
              <span className="text-sm font-medium">Reading Mode</span>
              <div className="flex p-1 rounded-xl bg-stone-100 dark:bg-zinc-800">
                {(['paginated', 'scroll'] as ReadingMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateSettings({ readingMode: mode })}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                      settings.readingMode === mode
                        ? 'bg-white dark:bg-zinc-900 text-stone-950 dark:text-white shadow-xs'
                        : 'text-stone-500 dark:text-zinc-400'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Tap Zones & Controls */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 px-1">
            Gestures &amp; Page Turning
          </h2>
          <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 divide-y divide-stone-100 dark:divide-zinc-800">
            <div className="p-4 space-y-2.5">
              <div className="text-sm font-medium">Tap-Zone Configuration</div>
              <div className="space-y-2">
                {tapZoneOptions.map((opt) => {
                  const active = settings.tapZoneLayout === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateSettings({ tapZoneLayout: opt.id })}
                      className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl text-left border transition-colors cursor-pointer ${
                        active
                          ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-zinc-950 dark:border-stone-100'
                          : 'bg-stone-50 dark:bg-zinc-800/70 border-transparent text-stone-800 dark:text-zinc-200'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.title}</div>
                      <div className="text-[11px] opacity-75 mt-0.5">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                updateSettings({ volumeKeyPageTurn: !settings.volumeKeyPageTurn })
              }
              className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between text-left cursor-pointer"
            >
              <div>
                <div className="text-sm font-medium">Volume-Key Page Turn</div>
                <div className="text-xs text-stone-500 dark:text-zinc-400">
                  Use hardware volume or arrow keys to turn pages
                </div>
              </div>
              <span
                className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 flex items-center shrink-0 ${
                  settings.volumeKeyPageTurn
                    ? 'bg-stone-900 dark:bg-sky-500 justify-end'
                    : 'bg-stone-300 dark:bg-zinc-700 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
              </span>
            </button>

            <div className="p-4 flex items-center justify-between gap-3">
              <span className="text-sm font-medium">Page Turn Animation</span>
              <div className="flex p-1 rounded-xl bg-stone-100 dark:bg-zinc-800">
                {(['slide', 'curl', 'none'] as PageAnimation[]).map((anim) => (
                  <button
                    key={anim}
                    type="button"
                    onClick={() => updateSettings({ pageAnimation: anim })}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                      settings.pageAnimation === anim
                        ? 'bg-white dark:bg-zinc-900 text-stone-950 dark:text-white shadow-xs'
                        : 'text-stone-500 dark:text-zinc-400'
                    }`}
                  >
                    {anim}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Theme Auto-Switch */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 px-1">
            Appearance &amp; Auto-Switch
          </h2>
          <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 divide-y divide-stone-100 dark:divide-zinc-800">
            <div className="p-4 space-y-2.5">
              <div className="text-sm font-medium">Theme Auto-Switch</div>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-stone-100 dark:bg-zinc-800">
                {(
                  [
                    { id: 'system', label: 'System' },
                    { id: 'schedule', label: 'Schedule' },
                    { id: 'off', label: 'Manual' },
                  ] as { id: ThemeAutoSwitch; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => updateSettings({ themeAutoSwitch: mode.id })}
                    className={`min-h-[38px] rounded-lg text-xs font-medium cursor-pointer ${
                      settings.themeAutoSwitch === mode.id
                        ? 'bg-white dark:bg-zinc-900 text-stone-950 dark:text-white shadow-xs'
                        : 'text-stone-500 dark:text-zinc-400'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {settings.themeAutoSwitch === 'schedule' && (
              <div className="p-4 grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs font-medium text-stone-500 dark:text-zinc-400">
                  <span>Dark Mode Starts</span>
                  <input
                    type="time"
                    value={settings.scheduleStart}
                    onChange={(e) => updateSettings({ scheduleStart: e.target.value })}
                    className="w-full h-10 rounded-xl bg-stone-100 dark:bg-zinc-800 px-3 text-sm text-stone-900 dark:text-stone-100"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-stone-500 dark:text-zinc-400">
                  <span>Light Mode Starts</span>
                  <input
                    type="time"
                    value={settings.scheduleEnd}
                    onChange={(e) => updateSettings({ scheduleEnd: e.target.value })}
                    className="w-full h-10 rounded-xl bg-stone-100 dark:bg-zinc-800 px-3 text-sm text-stone-900 dark:text-stone-100"
                  />
                </label>
              </div>
            )}
          </div>
        </section>

        {/* Library Defaults */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 px-1">
            Library Defaults
          </h2>
          <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 divide-y divide-stone-100 dark:divide-zinc-800">
            <div className="p-4 flex items-center justify-between gap-3">
              <span className="text-sm font-medium">Default View</span>
              <div className="flex p-1 rounded-xl bg-stone-100 dark:bg-zinc-800">
                {(['grid', 'list'] as const).map((view) => (
                  <button
                    key={view}
                    type="button"
                    onClick={() => updateLibraryPrefs({ viewMode: view })}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                      libraryPrefs.viewMode === view
                        ? 'bg-white dark:bg-zinc-900 text-stone-950 dark:text-white shadow-xs'
                        : 'text-stone-500 dark:text-zinc-400'
                    }`}
                  >
                    {view}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 flex items-center justify-between gap-3">
              <span className="text-sm font-medium">Default Sort</span>
              <select
                aria-label="Default library sort"
                value={libraryPrefs.sortBy}
                onChange={(e) =>
                  updateLibraryPrefs({ sortBy: e.target.value as LibrarySortBy })
                }
                className="h-10 rounded-xl bg-stone-100 dark:bg-zinc-800 px-3 text-xs font-medium focus:outline-none"
              >
                <option value="recent">Recent</option>
                <option value="title">Title</option>
                <option value="author">Author</option>
                <option value="progress">Progress</option>
              </select>
            </div>
          </div>
        </section>

        {/* Data & About */}
        <section className="space-y-2 pb-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 px-1">
            About Pages
          </h2>
          <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 p-4 space-y-3">
            <div>
              <div
                className="text-base font-semibold"
                style={{ fontFamily: "'Literata', Georgia, serif" }}
              >
                Pages
              </div>
              <p className="text-xs text-stone-500 dark:text-zinc-400 mt-1 leading-relaxed">
                A quiet, typography-first mobile ebook reader built for focused reading across
                EPUB, MOBI, AZW3, PDF, FB2, and CBZ libraries.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={resetSettings}
                className="min-h-[40px] px-3.5 rounded-xl bg-stone-100 dark:bg-zinc-800 text-xs font-medium cursor-pointer"
              >
                Reset Reading Settings
              </button>
              <button
                type="button"
                onClick={restoreSampleLibrary}
                className="min-h-[40px] px-3.5 rounded-xl bg-stone-100 dark:bg-zinc-800 text-xs font-medium cursor-pointer"
              >
                Restore Sample Library
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
