/**
 * PDF engine backed by pdfjs-dist (canvas + text layer).
 *
 * Stage 6 implements the full renderer. This stub satisfies the engine
 * interface so the factory compiles while foliate formats land first.
 */
import type { ReaderEngine, EngineTocItem } from './types';

export class PdfEngine implements ReaderEngine {
  readonly kind = 'pdf' as const;
  book: unknown = null;
  toc: EngineTocItem[] = [];
  isFixedLayout = true;
  dir = 'ltr' as const;

  constructor(private container: HTMLElement) {}

  async open(_file: Blob): Promise<void> {
    // Implemented in Stage 6.
    this.container.textContent = 'PDF rendering coming in Stage 6.';
  }
  async goTo(_target: string | number): Promise<void> {}
  async goToFraction(_fraction: number): Promise<void> {}
  async next(): Promise<void> {}
  async prev(): Promise<void> {}
  async goLeft(): Promise<void> {}
  async goRight(): Promise<void> {}
  async addAnnotation(_a: { value: string; color?: string; note?: string }): Promise<unknown> {
    return null;
  }
  async deleteAnnotation(_a: { value: string }): Promise<unknown> {
    return null;
  }
  async search(
    _q: string,
    _cb: (r: { cfi: string; excerpt: string; tocLabel: string }) => void
  ): Promise<void> {}
  clearSearch(): void {}
  getCFI(_index: number, _range?: Range): string {
    return '';
  }
  setStyles(_css: string): void {}
  destroy(): void {
    this.container.innerHTML = '';
  }
}

export async function extractPdfMetadata(_file: Blob): Promise<{
  title?: string;
  author?: string;
  toc: EngineTocItem[];
}> {
  return { toc: [] };
}
