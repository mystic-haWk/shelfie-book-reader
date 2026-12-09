/**
 * Engine abstraction shared by foliate-js and pdf.js backends.
 *
 * UI code only talks to <BookRenderer>. The engine lives entirely inside
 * this folder and `src/components/BookRenderer.tsx`.
 */

export interface EngineProgress {
  /** 0..1 overall book fraction */
  fraction: number;
  /** section index (foliate) or page index (pdf) */
  index: number;
  /** chapter/section title for the current location */
  chapterTitle: string;
  /** foliate CFI or `pdf:<page>` — location string persisted on the Book */
  location: string;
  /** toc label at current location */
  tocLabel?: string;
}

export interface EngineTocItem {
  label: string;
  href: string;
  subitems?: EngineTocItem[];
}

export interface EngineSearchResult {
  /** cfi (foliate) or `pdf:<page>` */
  cfi: string;
  excerpt: string;
  tocLabel: string;
  page?: number;
}

export interface EngineSelection {
  text: string;
  /** cfi range (foliate) or `pdf:<page>:<start>:<end>` offsets into page text */
  cfi: string;
  /** section/page index */
  index: number;
}

export interface ReaderEngine {
  /** pick by extension/mime inside the factory */
  readonly kind: 'foliate' | 'pdf';
  /** foliate book object (untyped) or pdf doc */
  book: unknown;
  toc: EngineTocItem[];
  /** fixed-layout books (CBZ / pre-paginated EPUB) */
  isFixedLayout: boolean;
  dir: 'ltr' | 'rtl';
  open(file: Blob): Promise<void>;
  goTo(target: string | number): Promise<void>;
  goToFraction(fraction: number): Promise<void>;
  next(): Promise<void> | void;
  prev(): Promise<void> | void;
  goLeft(): Promise<void> | void;
  goRight(): Promise<void> | void;
  addAnnotation(annotation: { value: string; id?: string; color?: string; note?: string }): Promise<unknown>;
  deleteAnnotation(annotation: { value: string; id?: string }): Promise<unknown>;
  search(
    query: string,
    onResult: (r: EngineSearchResult) => void
  ): Promise<void>;
  clearSearch(): void;
  getCFI(index: number, range?: Range): string;
  /** apply ReaderSettings-driven CSS to the iframe document */
  setStyles(css: string): void;
  destroy(): void;
}
