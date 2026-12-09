/**
 * Real book ingestion lives in `src/lib/importBook.ts` (Dexie + engine
 * metadata extraction). This bridge keeps only the Capacitor-facing bits.
 */

/**
 * Attempts to acquire a browser WakeLock when "Keep screen on" is enabled.
 * TODO(engine): When wrapped with Capacitor for Android, call
 * `@capacitor-community/keep-awake` (KeepAwake.keepAwake() / allowSleep()).
 */
export async function syncKeepScreenOn(enabled: boolean): Promise<() => void> {
  let sentinel: { release: () => Promise<void> } | null = null;

  if (enabled && typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
    try {
      const navWithWakeLock = navigator as Navigator & {
        wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      sentinel = await navWithWakeLock.wakeLock.request('screen');
    } catch {
      // Browser iframe or battery saver may reject WakeLock silently.
    }
  }

  return () => {
    if (sentinel) {
      sentinel.release().catch(() => {});
    }
  };
}
