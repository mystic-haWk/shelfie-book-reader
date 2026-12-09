import React from 'react';
import { BookOpen, Search, Settings } from 'lucide-react';
import { AppNavTab } from '../store/useAppStore';

interface BottomNavProps {
  activeTab: AppNavTab;
  onSelectTab: (tab: AppNavTab) => void;
}

const NAV_ITEMS: { id: AppNavTab; label: string; icon: React.FC<{ className?: string; strokeWidth?: number }> }[] = [
  { id: 'library', label: 'Library', icon: BookOpen },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="Primary"
      className="fixed bottom-0 left-0 right-0 z-30 bg-stone-50/92 dark:bg-zinc-950/92 backdrop-blur-md border-t border-stone-200/80 dark:border-zinc-800/80 pb-safe"
    >
      <div className="max-w-3xl mx-auto grid grid-cols-3 h-14">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors duration-200 cursor-pointer ${
                isActive
                  ? 'text-stone-950 dark:text-stone-50'
                  : 'text-stone-400 dark:text-zinc-500 active:text-stone-700 dark:active:text-zinc-300'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.75} />
              <span className={`text-[10.5px] leading-none tracking-tight ${isActive ? 'font-semibold' : 'font-medium'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
