import { FontFamilyOption, HighlightColor, ReaderSettings, ReadingTheme } from '../types';

export interface ResolvedThemePalette {
  id: ReadingTheme;
  label: string;
  background: string;
  text: string;
  muted: string;
  surface: string;
  border: string;
  accent: string;
  isDark: boolean;
}

export const THEME_PRESETS: Record<Exclude<ReadingTheme, 'custom'>, ResolvedThemePalette> = {
  light: {
    id: 'light',
    label: 'Light',
    background: '#FBFBF9',
    text: '#1C1C1E',
    muted: '#6E6E73',
    surface: '#F2F2F0',
    border: 'rgba(28, 28, 30, 0.09)',
    accent: '#0A84FF',
    isDark: false,
  },
  sepia: {
    id: 'sepia',
    label: 'Sepia',
    background: '#F5EEDC',
    text: '#3D2F21',
    muted: '#7A6754',
    surface: '#EBE1C8',
    border: 'rgba(61, 47, 33, 0.11)',
    accent: '#B45309',
    isDark: false,
  },
  dark: {
    id: 'dark',
    label: 'Dark',
    background: '#1C1C1E',
    text: '#E5E5EA',
    muted: '#98989F',
    surface: '#2C2C2E',
    border: 'rgba(255, 255, 255, 0.1)',
    accent: '#38BDF8',
    isDark: true,
  },
  amoled: {
    id: 'amoled',
    label: 'AMOLED',
    background: '#000000',
    text: '#D4D4D8',
    muted: '#8E8E93',
    surface: '#141416',
    border: 'rgba(255, 255, 255, 0.11)',
    accent: '#38BDF8',
    isDark: true,
  },
};

function isHexDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6 && clean.length !== 3) return false;
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5;
}

export function isTimeInSchedule(now: Date, startHHmm: string, endHHmm: string): boolean {
  const [sh, sm] = startHHmm.split(':').map(Number);
  const [eh, em] = endHHmm.split(':').map(Number);
  if (Number.isNaN(sh) || Number.isNaN(sm) || Number.isNaN(eh) || Number.isNaN(em)) {
    return false;
  }
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;

  if (startMins <= endMins) {
    return currentMins >= startMins && currentMins < endMins;
  }
  // Overnight window (e.g., 20:00 -> 07:00)
  return currentMins >= startMins || currentMins < endMins;
}

export function getEffectiveSystemDark(settings: ReaderSettings): boolean {
  if (settings.themeAutoSwitch === 'system') {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  }
  if (settings.themeAutoSwitch === 'schedule') {
    return isTimeInSchedule(new Date(), settings.scheduleStart, settings.scheduleEnd);
  }
  return settings.theme === 'dark' || settings.theme === 'amoled';
}

export function resolveReaderTheme(settings: ReaderSettings): ResolvedThemePalette {
  // Auto-switch only applies while the base theme itself is 'system'-driven.
  // An explicit Light/Dark pick in the reader must stick: previously the
  // 'system'/'schedule' auto-switch remapped an explicit 'light' pick to the
  // dark palette whenever the OS was in dark mode (and vice versa), so the
  // background never matched the theme the user selected.
  let targetTheme = settings.theme;

  if (targetTheme === 'light' || targetTheme === 'dark') {
    if (settings.themeAutoSwitch === 'system') {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
      targetTheme = prefersDark ? 'dark' : 'light';
    } else if (settings.themeAutoSwitch === 'schedule') {
      targetTheme = isTimeInSchedule(new Date(), settings.scheduleStart, settings.scheduleEnd)
        ? 'dark'
        : 'light';
    }
  }

  if (targetTheme === 'custom') {
    const dark = isHexDark(settings.customTheme.background);
    return {
      id: 'custom',
      label: 'Custom',
      background: settings.customTheme.background,
      text: settings.customTheme.text,
      muted: dark ? 'rgba(255,255,255,0.62)' : 'rgba(20,20,22,0.58)',
      surface: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
      border: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.09)',
      accent: dark ? '#38BDF8' : '#0A84FF',
      isDark: dark,
    };
  }

  return THEME_PRESETS[targetTheme];
}

export function getFontFamilyStack(font: FontFamilyOption): string {
  switch (font) {
    case 'serif':
      return "'Literata', 'Georgia', 'Times New Roman', serif";
    case 'sans':
      return "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
    case 'dyslexic':
      return "'Atkinson Hyperlegible', 'OpenDyslexic', -apple-system, sans-serif";
    case 'mono':
      return "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace";
  }
}

export const FONT_OPTIONS: { id: FontFamilyOption; label: string; sample: string }[] = [
  { id: 'serif', label: 'Serif', sample: 'Literata' },
  { id: 'sans', label: 'Sans', sample: 'Jakarta' },
  { id: 'dyslexic', label: 'Dyslexic', sample: 'Atkinson' },
  { id: 'mono', label: 'Mono', sample: 'JetBrains' },
];

export const HIGHLIGHT_COLORS: Record<
  HighlightColor,
  { label: string; swatch: string; bgLight: string; bgDark: string }
> = {
  yellow: {
    label: 'Yellow',
    swatch: '#FACC15',
    bgLight: 'rgba(250, 204, 21, 0.34)',
    bgDark: 'rgba(250, 204, 21, 0.24)',
  },
  green: {
    label: 'Green',
    swatch: '#4ADE80',
    bgLight: 'rgba(74, 222, 128, 0.30)',
    bgDark: 'rgba(74, 222, 128, 0.22)',
  },
  blue: {
    label: 'Blue',
    swatch: '#60A5FA',
    bgLight: 'rgba(96, 165, 250, 0.30)',
    bgDark: 'rgba(96, 165, 250, 0.24)',
  },
  pink: {
    label: 'Pink',
    swatch: '#F472B6',
    bgLight: 'rgba(244, 114, 182, 0.30)',
    bgDark: 'rgba(244, 114, 182, 0.24)',
  },
};
