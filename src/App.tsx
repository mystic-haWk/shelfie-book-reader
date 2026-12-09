import { useEffect } from 'react';
import { useAppStore } from './store/useAppStore';
import { getEffectiveSystemDark } from './lib/themes';
import { BottomNav } from './components/BottomNav';
import { LibraryScreen } from './screens/LibraryScreen';
import { SearchScreen } from './screens/SearchScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { ReaderScreen } from './screens/ReaderScreen';

export default function App() {
  const { books, openBookId, activeTab, setActiveTab, settings } = useAppStore();

  const openBook = books.find((b) => b.id === openBookId) ?? null;

  // Sync root <html> .dark class with system preference, schedule, or manual theme
  useEffect(() => {
    const applyThemeClass = () => {
      const isDark = getEffectiveSystemDark(settings);
      document.documentElement.classList.toggle('dark', isDark);
    };

    applyThemeClass();

    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const handleMediaChange = () => applyThemeClass();
    media?.addEventListener?.('change', handleMediaChange);

    // Re-check every minute when schedule auto-switch is enabled
    const interval =
      settings.themeAutoSwitch === 'schedule'
        ? window.setInterval(applyThemeClass, 60000)
        : undefined;

    return () => {
      media?.removeEventListener?.('change', handleMediaChange);
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [settings]);

  return (
    <div className="min-h-full bg-stone-50 dark:bg-zinc-950 text-stone-900 dark:text-stone-100">
      {openBook ? (
        <ReaderScreen key={openBook.id} book={openBook} />
      ) : (
        <>
          {activeTab === 'library' && <LibraryScreen />}
          {activeTab === 'search' && <SearchScreen />}
          {activeTab === 'settings' && <SettingsScreen />}
          <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
        </>
      )}
    </div>
  );
}
