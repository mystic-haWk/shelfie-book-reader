/**
 * foliate-js engine wrapper.
 *
 * Only this module (and BookRenderer.tsx inside src/components) may touch
 * foliate-js. UI code never imports it directly (see CLAUDE.md).
 */
import { Overlayer } from '../vendor/foliate-js/overlayer.js';
import * as CFI from '../vendor/foliate-js/epubcfi.js';
import type { ReaderEngine, EngineSearchResult, EngineTocItem } from './types';

// Side-effect import: registers the <foliate-view> custom element.
import '../vendor/foliate-js/view.js';

export interface FoliateViewElement extends HTMLElement {
  book: any;
  renderer: any;
  lastLocation: any;
  isFixedLayout: boolean;
  open(book: Blob | object): Promise<void>;
  goTo(target: string | number | object): Promise<any>;
  goToFraction(fraction: number): Promise<void>;
  next(distance?: number): Promise<void>;
  prev(distance?: number): Promise<void>;
  goLeft(): Promise<void>;
  goRight(): Promise<void>;
  getCFI(index: number, range?: Range): string;
  addAnnotation(annotation: any, remove?: boolean): Promise<any>;
  deleteAnnotation(annotation: any): Promise<any>;
  search(opts: any): AsyncGenerator<any>;
  clearSearch(): void;
  close(): void;
  init(opts: { lastLocation?: string; showTextStart?: boolean }): Promise<void>;
}

export async function ensureFoliateView(): Promise<FoliateViewElement> {
  const el = document.createElement('foliate-view') as FoliateViewElement;
  return el;
}

export function foliateViewToEngine(view: FoliateViewElement): ReaderEngine {
  const engine: ReaderEngine = {
    kind: 'foliate',
    get book() {
      return view.book;
    },
    get toc(): EngineTocItem[] {
      return (view.book?.toc ?? []) as EngineTocItem[];
    },
    get isFixedLayout() {
      return !!view.isFixedLayout;
    },
    get dir() {
      return (view.book?.dir === 'rtl' ? 'rtl' : 'ltr') as 'ltr' | 'rtl';
    },
    async open(file: Blob) {
      await view.open(file);
    },
    async goTo(target: string | number) {
      await view.goTo(target as any);
    },
    async goToFraction(fraction: number) {
      await view.goToFraction(fraction);
    },
    next() {
      return view.next();
    },
    prev() {
      return view.prev();
    },
    goLeft() {
      return view.goLeft();
    },
    goRight() {
      return view.goRight();
    },
    addAnnotation(annotation) {
      return view.addAnnotation(annotation);
    },
    deleteAnnotation(annotation) {
      return view.deleteAnnotation(annotation);
    },
    async search(query: string, onResult: (r: EngineSearchResult) => void) {
      const gen = view.search({ query });
      for await (const result of gen) {
        if (result === 'done') break;
        if (result?.subitems) {
          for (const sub of result.subitems) {
            onResult({
              cfi: sub.cfi,
              excerpt: sub.excerpt ?? '',
              tocLabel: result.label ?? '',
            });
          }
        } else if (result?.progress !== undefined && !result.cfi) {
          continue;
        }
      }
    },
    clearSearch() {
      view.clearSearch();
    },
    getCFI(index: number, range?: Range) {
      return view.getCFI(index, range);
    },
    setStyles(css: string) {
      view.renderer?.setStyles?.(css);
    },
    destroy() {
      try {
        view.close();
      } catch {
        /* ignore */
      }
    },
  };
  return engine;
}

/** Build a CFI range string from a DOM Range inside a section doc. */
export function rangeToCFI(view: FoliateViewElement, index: number, range: Range): string {
  return view.getCFI(index, range);
}

export { Overlayer, CFI };
