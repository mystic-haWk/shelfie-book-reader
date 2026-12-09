/**
 * PDF engine backed by pdfjs-dist (canvas + text layer).
 *
 * Rendering model:
 * - One scroll container holds every page wrapper.
 * - Pages render lazily via IntersectionObserver (canvas at device pixel
 *   ratio + pdf.js TextLayer for selection).
 * - Paginated mode shows a single page (scroll container scrolls to it);
 *   scrolled mode is a continuous vertical list.
 *
 * UI code never imports pdfjs-dist directly — this module is the only
 * place that does (besides PdfRenderer's CSS import).
 */
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ReaderEngine, EngineTocItem, EngineProgress } from './types';
import type { PageAnimation } from '../types';

/** Slide duration for paginated page turns (matches the sample-book CSS). */
export const PDF_SLIDE_MS = 220;

export function pdfSlideKeyframes(fromX: number, toX: number): Keyframe[] {
  return [
    { transform: `translateX(${fromX}px)` },
    { transform: `translateX(${toX}px)` },
  ];
}

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfPageEntry {
  pageNumber: number; // 1-based
  wrapper: HTMLDivElement;
  canvas: HTMLCanvasElement;
  textLayerEl: HTMLDivElement;
  annotationLayerEl: HTMLDivElement;
  rendered: boolean;
  rendering: boolean;
  pageText: string;
  textItems: { str: string; el: HTMLElement }[];
  annotations: HTMLDivElement[];
}

interface PdfAnnotation {
  value: string; // pdf:<page0>:<start>:<end>
  id?: string; // app highlight id (for tap lookup)
  color?: string;
  note?: string;
  page: number; // 0-based
  start: number;
  end: number;
}

export function parsePdfLocation(loc: string): { page: number; start: number; end: number } | null {
  const m = loc.match(/^pdf:(\d+)(?::(\d+)(?::(\d+))?)?$/);
  if (!m) return null;
  return { page: Number(m[1]), start: Number(m[2] ?? 0), end: Number(m[3] ?? 0) };
}

export function pdfLocation(page0: number, start = 0, end = 0): string {
  return `pdf:${page0}:${start}:${end}`;
}

export class PdfEngine implements ReaderEngine {
  readonly kind = 'pdf' as const;
  book: unknown = null;
  toc: EngineTocItem[] = [];
  isFixedLayout = true;
  dir = 'ltr' as const;

  private doc: pdfjsLib.PDFDocumentProxy | null = null;
  private container: HTMLElement;
  private scrollEl: HTMLDivElement;
  private pages = new Map<number, PdfPageEntry>();
  private observer: IntersectionObserver | null = null;
  private currentPage = 0; // 0-based
  private mode: 'paginated' | 'scrolled' = 'paginated';
  private pageWidth = 595;
  private pageHeight = 842;
  private annotations = new Map<string, PdfAnnotation>();
  private searchMarks = new Map<number, { start: number; end: number }[]>();
  /** 'slide'/'curl' animate paginated turns; 'none' cuts instantly. */
  pageAnimation: PageAnimation = 'slide';
  private animating = false;
  onProgressCb: ((p: EngineProgress) => void) | null = null;
  onSelectionCb: ((sel: { text: string; cfi: string; index: number; rect: { top: number; left: number; width: number; height: number } }) => void) | null = null;
  onReadyCb: (() => void) | null = null;
  private destroyed = false;
  private resizeTimer: number | undefined;

  constructor(container: HTMLElement, mode: 'paginated' | 'scrolled' = 'paginated') {
    this.container = container;
    this.mode = mode;
    this.scrollEl = document.createElement('div');
    // Flex column + margin:auto on children (see centerCurrentPage) centers
    // the current page vertically when it is shorter than the viewport
    // (e.g. landscape/scanned image pages on a tall phone) while keeping
    // taller pages scrollable in scroll mode.
    this.scrollEl.style.cssText =
      'width:100%;height:100%;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;position:relative;overscroll-behavior:contain;';
    this.scrollEl.setAttribute('data-pdf-scroll', '');
    container.appendChild(this.scrollEl);
    this.scrollEl.addEventListener('scroll', this.handleScroll, { passive: true });

    this.observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            const pn = Number((e.target as HTMLElement).dataset.page);
            if (pn) void this.renderPage(pn);
          }
        }
      },
      { root: this.scrollEl, rootMargin: '400px 0px' }
    );

    const ro = new ResizeObserver(() => {
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.handleResize(), 150);
    });
    ro.observe(container);
    (this as any)._ro = ro;
  }

  async open(file: Blob): Promise<void> {
    const data = await file.arrayBuffer();
    this.doc = await pdfjsLib.getDocument({
      data,
      wasmUrl: `${window.location.origin}/wasm/`,
    }).promise;
    this.book = this.doc;
    const meta = await this.doc.getMetadata().catch(() => null);
    const outline = await this.doc.getOutline().catch(() => null);
    this.toc = outlineToToc(outline);
    void meta; // metadata surfaced via extractPdfMetadata at import time

    const first = await this.doc.getPage(1);
    const vp = first.getViewport({ scale: 1 });
    this.pageWidth = vp.width;
    this.pageHeight = vp.height;

    const frag = document.createDocumentFragment();
    for (let i = 1; i <= this.doc.numPages; i++) {
      const entry = this.createPageShell(i);
      this.pages.set(i, entry);
      frag.appendChild(entry.wrapper);
      this.observer?.observe(entry.wrapper);
    }
    this.scrollEl.appendChild(frag);
    this.onReadyCb?.();
  }

  private createPageShell(pageNumber: number): PdfPageEntry {
    const wrapper = document.createElement('div');
    wrapper.dataset.page = String(pageNumber);
    wrapper.style.cssText =
      'position:relative;margin:0 auto 16px auto;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,0.18);overflow:hidden;flex:0 0 auto;';
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;';
    const textLayerEl = document.createElement('div');
    textLayerEl.className = 'textLayer';
    textLayerEl.style.cssText =
      'position:absolute;inset:0;overflow:hidden;opacity:1;line-height:1;text-size-adjust:none;forced-color-adjust:none;transform-origin:0 0;';
    const annotationLayerEl = document.createElement('div');
    annotationLayerEl.className = 'annotationLayer';
    const hlLayer = document.createElement('div');
    hlLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
    hlLayer.dataset.hlLayer = '';
    wrapper.append(canvas, textLayerEl, annotationLayerEl, hlLayer);
    wrapper.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const hlEl = target.closest('[data-pdf-hl]') as HTMLElement | null;
      if (hlEl) {
        const value = hlEl.dataset.pdfHl!;
        this.dispatchShowAnnotation(value);
      }
    });
    return {
      pageNumber,
      wrapper,
      canvas,
      textLayerEl,
      annotationLayerEl,
      rendered: false,
      rendering: false,
      pageText: '',
      textItems: [],
      annotations: [],
    };
  }

  private dispatchShowAnnotation(value: string) {
    // PdfRenderer listens for this via a callback registry.
    (this as any)._onShowAnnotation?.(value);
  }
  setOnShowAnnotation(cb: ((value: string) => void) | null) {
    (this as any)._onShowAnnotation = cb;
  }

  setMode(mode: 'paginated' | 'scrolled') {
    this.mode = mode;
    if (mode === 'paginated') {
      this.cancelSlide();
      // Show only current page (rendered first by goTo; here just display).
      for (const entry of this.pages.values()) {
        entry.wrapper.style.display = entry.pageNumber - 1 === this.currentPage ? '' : 'none';
      }
      this.centerCurrentPage();
    } else {
      for (const entry of this.pages.values()) entry.wrapper.style.display = '';
      void this.goTo(this.currentPage);
    }
  }

  /** Clear any in-flight slide transforms and release the swipe lock. */
  private cancelSlide() {
    for (const entry of this.pages.values()) {
      entry.wrapper.style.transform = '';
      entry.wrapper.style.transition = '';
    }
    this.animating = false;
  }

  /**
   * Paginated page turn with a horizontal slide: the incoming page enters
   * from the swipe side while the outgoing page exits the opposite side.
   * The target is rendered first so there is never a blank frame (the old
   * hide-then-render-then-center order caused a millisecond jump glitch).
   *
   * Both pages are placed in an absolutely-positioned overlay anchored to
   * the current page's live box (same left/top/width/height) for the
   * duration of the slide, so their vertical positions can never diverge
   * mid-animation — the previous flex-flow approach stacked the incoming
   * page below the outgoing one (different heights/margins), which made
   * the incoming page appear to drop and misalign. The overlay is removed
   * afterwards, leaving the exact centered layout from centerCurrentPage().
   * Returns false if no page was shown (out of range, or already sliding).
   */
  private async slideToPage(next0: number, dir: 1 | -1): Promise<boolean> {
    if (!this.doc || this.animating) return false;
    if (next0 < 0 || next0 > this.doc.numPages - 1) return false;
    const prevEntry = this.pages.get(this.currentPage + 1);
    const nextEntry = this.pages.get(next0 + 1);
    if (!nextEntry || next0 === this.currentPage) return false;

    this.animating = true;
    let overlay: HTMLDivElement | null = null;
    try {
      // Render the target before touching what's on screen.
      await this.renderPage(next0 + 1);
      if (this.destroyed || this.mode !== 'paginated' || !this.animating) return false;

      const plainCut = () => {
        for (const entry of this.pages.values()) {
          entry.wrapper.style.display =
            entry.pageNumber - 1 === this.currentPage ? '' : 'none';
          entry.wrapper.style.transform = '';
        }
        this.centerCurrentPage();
      };

      if (this.pageAnimation === 'none' || !prevEntry) {
        this.currentPage = next0;
        plainCut();
        return true;
      }

      // Live box of the page currently on screen, in scroll-container
      // coordinates. Both pages are pinned to this exact box.
      const prevRect = prevEntry.wrapper.getBoundingClientRect();
      const scrollRect = this.scrollEl.getBoundingClientRect();
      const pageW = prevRect.width || this.pageDisplayWidth();
      const pageH = prevRect.height || nextEntry.wrapper.offsetHeight;
      const slideW = nextEntry.wrapper.offsetWidth;
      if (pageW <= 0 || pageH <= 0 || slideW <= 0) {
        this.currentPage = next0;
        plainCut();
        return true;
      }
      const boxLeft = prevRect.left - scrollRect.left + this.scrollEl.scrollLeft;
      const boxTop = prevRect.top - scrollRect.top + this.scrollEl.scrollTop;

      // Overlay replaces both pages in flow (they are hidden) so the flex
      // column layout of the single visible page cannot move either one.
      overlay = document.createElement('div');
      overlay.style.cssText =
        'position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;';
      const mkLayer = (entry: PdfPageEntry, z: number) => {
        const layer = document.createElement('div');
        layer.style.cssText =
          `position:absolute;left:${boxLeft}px;top:${boxTop}px;width:${pageW}px;height:${pageH}px;` +
          `overflow:hidden;box-shadow:0 1px 6px rgba(0,0,0,0.18);z-index:${z};will-change:transform;`;
        layer.appendChild(entry.canvas.cloneNode(true) as HTMLCanvasElement);
        return layer;
      };
      const prevLayer = mkLayer(prevEntry, 0);
      const nextLayer = mkLayer(nextEntry, 1);
      nextLayer.style.transform = `translateX(${dir * slideW}px)`;
      prevLayer.style.transform = 'translateX(0px)';
      overlay.append(prevLayer, nextLayer);
      prevEntry.wrapper.style.display = 'none';
      nextEntry.wrapper.style.display = 'none';
      this.scrollEl.appendChild(overlay);

      // Force a style flush so the start positions paint before animating.
      void nextLayer.offsetWidth;

      const ease = 'cubic-bezier(0.16, 1, 0.3, 1)';
      nextLayer.style.transition = `transform ${PDF_SLIDE_MS}ms ${ease}`;
      prevLayer.style.transition = `transform ${PDF_SLIDE_MS}ms ${ease}`;
      nextLayer.style.transform = 'translateX(0px)';
      prevLayer.style.transform = `translateX(${-dir * slideW}px)`;

      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        nextLayer.addEventListener('transitionend', done, { once: true });
        window.setTimeout(done, PDF_SLIDE_MS + 80);
      });

      if (this.destroyed) return false;
      overlay.remove();
      overlay = null;
      this.currentPage = next0;
      plainCut();
      return true;
    } catch {
      // Fall back to the plain centered cut on any failure.
      try {
        overlay?.remove();
        for (const entry of this.pages.values()) {
          entry.wrapper.style.transform = '';
          entry.wrapper.style.transition = '';
          entry.wrapper.style.zIndex = '';
        }
        this.currentPage = next0;
        for (const entry of this.pages.values()) {
          entry.wrapper.style.display =
            entry.pageNumber - 1 === this.currentPage ? '' : 'none';
        }
        this.centerCurrentPage();
      } catch {
        /* ignore */
      }
      return true;
    } finally {
      overlay?.remove();
      this.animating = false;
    }
  }

  /**
   * Vertically center the current page in paginated mode. Pages are sized
   * by width only, so landscape/scanned image pages can be far shorter
   * than the viewport; with margin:auto on flex children the short page
   * centers, and taller-than-viewport pages simply start at the top and
   * remain scrollable. No-op when nothing is visible yet.
   */
  private centerCurrentPage() {
    const visible = Array.from(this.pages.values()).filter(
      (e) => e.wrapper.style.display !== 'none'
    );
    for (const entry of this.pages.values()) {
      entry.wrapper.style.marginTop = '0';
      entry.wrapper.style.marginBottom = '16px';
    }
    if (visible.length === 0) return;
    if (visible.length === 1) {
      const only = visible[0];
      only.wrapper.style.marginTop = 'auto';
      only.wrapper.style.marginBottom = 'auto';
    }
    this.scrollEl.scrollTop = 0;
  }

  private pageDisplayWidth(): number {
    const w = this.scrollEl.clientWidth || this.container.clientWidth || 390;
    return Math.max(240, w - 16);
  }

  private async renderPage(pageNumber: number): Promise<void> {
    if (!this.doc || this.destroyed) return;
    const entry = this.pages.get(pageNumber);
    if (!entry || entry.rendered || entry.rendering) return;
    entry.rendering = true;
    try {
      const page = await this.doc.getPage(pageNumber);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const scale = this.pageDisplayWidth() / this.pageWidth;
      const viewport = page.getViewport({ scale });
      entry.wrapper.style.width = `${viewport.width}px`;
      entry.wrapper.style.height = `${viewport.height}px`;

      const canvasViewport = page.getViewport({ scale: scale * dpr });
      entry.canvas.width = Math.floor(canvasViewport.width);
      entry.canvas.height = Math.floor(canvasViewport.height);
      entry.canvas.style.width = `${viewport.width}px`;
      entry.canvas.style.height = `${viewport.height}px`;
      const ctx = entry.canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvas: entry.canvas, canvasContext: ctx, viewport: canvasViewport } as any).promise;
      }

      // Text layer (selection)
      entry.textLayerEl.innerHTML = '';
      const textLayer = new pdfjsLib.TextLayer({
        textContentSource: page.streamTextContent(),
        container: entry.textLayerEl,
        viewport,
      });
      await textLayer.render();
      // Collect text items for search/selection offset mapping
      entry.textItems = textLayer.textDivs.map((el, i) => ({
        str: textLayer.textContentItemsStr[i] ?? el.textContent ?? '',
        el,
      }));
      entry.pageText = entry.textItems.map((t) => t.str).join(' ');
      entry.textLayerEl.setAttribute('data-page-text', entry.pageText);

      entry.rendered = true;
      entry.rendering = false;
      this.paintPageAnnotations(pageNumber);
      this.attachSelectionListeners(entry);
    } catch (err) {
      entry.rendering = false;
      console.error(`Failed to render PDF page ${pageNumber}`, err);
    }
  }

  private attachSelectionListeners(entry: PdfPageEntry) {
    const handler = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) return;
      const range = sel.getRangeAt(0);
      const text = sel.toString();
      if (!range.intersectsNode(entry.textLayerEl)) return;
      const offsets = this.rangeToTextOffsets(entry, range);
      if (!offsets) return;
      const rect = range.getBoundingClientRect();
      this.onSelectionCb?.({
        text,
        cfi: pdfLocation(entry.pageNumber - 1, offsets.start, offsets.end),
        index: entry.pageNumber - 1,
        rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
      });
    };
    entry.textLayerEl.addEventListener('selectionchange' as any, handler as any);
    let timer: number | undefined;
    const debounced = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(handler, 280);
    };
    document.addEventListener('selectionchange', debounced);
    (entry as any)._selCleanup = () => window.clearTimeout(timer);
    entry.textLayerEl.addEventListener('mouseup', handler);
    entry.textLayerEl.addEventListener('touchend', () => window.setTimeout(handler, 60));
  }

  /** Map a DOM Range inside the text layer to char offsets in pageText. */
  private rangeToTextOffsets(
    entry: PdfPageEntry,
    range: Range
  ): { start: number; end: number } | null {
    // Walk textDivs in order; offsets are cumulative with single-space joins.
    let acc = 0;
    const indexOfNode = (node: Node): number => {
      let n: Node | null = node;
      while (n && n.parentElement !== entry.textLayerEl) n = n.parentElement;
      if (!n) return -1;
      return Array.from(entry.textLayerEl.children).indexOf(n as HTMLElement);
    };
    const startItem = indexOfNode(range.startContainer);
    const endItem = indexOfNode(range.endContainer);
    if (startItem < 0 || endItem < 0) return null;
    let start = 0;
    let end = 0;
    for (let i = 0; i < entry.textItems.length; i++) {
      const itemLen = entry.textItems[i].str.length;
      if (i === startItem) start = acc + range.startOffset;
      if (i === endItem) end = acc + range.endOffset;
      acc += itemLen + 1; // +1 for the join space
    }
    if (end <= start) end = start + range.toString().length;
    return { start, end };
  }

  /** Find DOM Range for a char offset span inside a rendered page. */
  private findRangeForOffsets(entry: PdfPageEntry, start: number, end: number): Range | null {
    let acc = 0;
    let startNode: Node | null = null;
    let startOff = 0;
    let endNode: Node | null = null;
    let endOff = 0;
    for (let i = 0; i < entry.textItems.length; i++) {
      const item = entry.textItems[i];
      const itemEnd = acc + item.str.length;
      if (!startNode && start >= acc && start <= itemEnd) {
        startNode = item.el.firstChild ?? item.el;
        startOff = Math.min(start - acc, item.str.length);
      }
      if (!endNode && end >= acc && end <= itemEnd) {
        endNode = item.el.firstChild ?? item.el;
        endOff = Math.min(end - acc, item.str.length);
      }
      acc = itemEnd + 1;
      if (startNode && endNode) break;
    }
    if (!startNode) return null;
    if (!endNode) {
      endNode = startNode;
      endOff = startOff;
    }
    const range = document.createRange();
    try {
      range.setStart(startNode, startOff);
      range.setEnd(endNode, endOff);
    } catch {
      return null;
    }
    return range;
  }

  private paintPageAnnotations(pageNumber: number) {
    const entry = this.pages.get(pageNumber);
    if (!entry) return;
    const hlLayer = entry.wrapper.querySelector('[data-hl-layer]') as HTMLDivElement | null;
    if (!hlLayer) return;
    hlLayer.innerHTML = '';
    entry.annotations = [];
    const wrapperRect = entry.wrapper.getBoundingClientRect();

    const paint = (value: string, start: number, end: number, color: string, isSearch: boolean) => {
      const range = this.findRangeForOffsets(entry, start, end);
      if (!range) return;
      const rects = range.getClientRects();
      for (const rect of rects) {
        const div = document.createElement('div');
        if (!isSearch) div.dataset.pdfHl = value; // carries `hl:<id>` key
        div.style.cssText = `position:absolute;left:${rect.left - wrapperRect.left}px;top:${rect.top - wrapperRect.top}px;width:${rect.width}px;height:${rect.height}px;background:${color};opacity:${isSearch ? 0.35 : 0.32};border-radius:2px;pointer-events:${isSearch ? 'none' : 'auto'};cursor:${isSearch ? 'default' : 'pointer'};`;
        hlLayer.appendChild(div);
        entry.annotations.push(div);
      }
    };

    for (const ann of this.annotations.values()) {
      if (ann.page === pageNumber - 1) {
        paint(ann.id ? `hl:${ann.id}` : ann.value, ann.start, ann.end, ann.color ?? '#facc15', false);
      }
    }
    const searches = this.searchMarks.get(pageNumber - 1) ?? [];
    for (const s of searches) paint('', s.start, s.end, '#38bdf8', true);
  }

  private handleScroll = () => {
    if (this.mode === 'scrolled') this.updateCurrentFromScroll();
  };

  private updateCurrentFromScroll() {
    const scrollTop = this.scrollEl.scrollTop;
    const viewportMid = scrollTop + this.scrollEl.clientHeight * 0.4;
    let current = 0;
    for (const entry of this.pages.values()) {
      if (entry.wrapper.offsetTop <= viewportMid) current = entry.pageNumber - 1;
    }
    if (current !== this.currentPage) {
      this.currentPage = current;
      this.emitProgress();
    }
  }

  private emitProgress() {
    if (!this.doc) return;
    const total = this.doc.numPages;
    const fraction = total <= 1 ? 1 : this.currentPage / (total - 1);
    this.onProgressCb?.({
      fraction,
      index: this.currentPage,
      chapterTitle: this.tocLabelForPage(this.currentPage) ?? `Page ${this.currentPage + 1}`,
      location: pdfLocation(this.currentPage),
      tocLabel: this.tocLabelForPage(this.currentPage),
    });
  }

  private tocLabelForPage(page0: number): string | undefined {
    // toc entries carry pdf:<page> hrefs
    let label: string | undefined;
    const walk = (items: EngineTocItem[]) => {
      for (const it of items) {
        const parsed = parsePdfLocation(it.href);
        if (parsed && parsed.page <= page0) label = it.label;
        if (it.subitems) walk(it.subitems);
      }
    };
    walk(this.toc);
    return label;
  }

  async goTo(target: string | number): Promise<void> {
    let page0 = 0;
    if (typeof target === 'number') page0 = target;
    else {
      const parsed = parsePdfLocation(target);
      page0 = parsed ? parsed.page : 0;
    }
    if (!this.doc) return;
    page0 = Math.max(0, Math.min(this.doc.numPages - 1, page0));
    if (this.mode === 'paginated') {
      // Render first so the target has its final size, then swap and
      // center: hiding the old page before rendering caused a visible
      // jump glitch. Jumps (TOC/bookmarks/seeks) cut instantly; only
      // next()/prev() animate.
      this.cancelSlide();
      await this.renderPage(page0 + 1);
      if (this.destroyed) return;
      this.currentPage = page0;
      for (const entry of this.pages.values()) {
        entry.wrapper.style.display = entry.pageNumber - 1 === page0 ? '' : 'none';
        entry.wrapper.style.transform = '';
      }
      this.centerCurrentPage();
    } else {
      this.currentPage = page0;
      const entry = this.pages.get(page0 + 1);
      if (entry) {
        entry.wrapper.scrollIntoView({ behavior: 'auto', block: 'start' });
        await this.renderPage(page0 + 1);
      }
    }
    this.emitProgress();
  }

  async goToFraction(fraction: number): Promise<void> {
    if (!this.doc) return;
    const page = Math.round(Math.max(0, Math.min(1, fraction)) * (this.doc.numPages - 1));
    await this.goTo(page);
  }

  async next(): Promise<void> {
    if (!this.doc) return;
    if (this.mode === 'scrolled') {
      this.scrollEl.scrollBy({ top: this.scrollEl.clientHeight * 0.9, behavior: 'smooth' });
      return;
    }
    if (this.currentPage >= this.doc.numPages - 1) return;
    // Paginated: slide left into the next page (no-op if already animating).
    if (await this.slideToPage(this.currentPage + 1, 1)) this.emitProgress();
  }

  async prev(): Promise<void> {
    if (!this.doc) return;
    if (this.mode === 'scrolled') {
      this.scrollEl.scrollBy({ top: -this.scrollEl.clientHeight * 0.9, behavior: 'smooth' });
      return;
    }
    if (this.currentPage <= 0) return;
    // Paginated: slide right into the previous page.
    if (await this.slideToPage(this.currentPage - 1, -1)) this.emitProgress();
  }

  async goLeft(): Promise<void> {
    return this.prev();
  }
  async goRight(): Promise<void> {
    return this.next();
  }

  async addAnnotation(annotation: { value: string; id?: string; color?: string; note?: string }): Promise<unknown> {
    const parsed = parsePdfLocation(annotation.value);
    if (!parsed) return null;
    const key = annotation.id ? `hl:${annotation.id}` : annotation.value;
    this.annotations.set(key, {
      value: annotation.value,
      id: annotation.id,
      color: annotation.color,
      note: annotation.note,
      page: parsed.page,
      start: parsed.start,
      end: parsed.end,
    });
    this.paintPageAnnotations(parsed.page + 1);
    return { index: parsed.page, label: this.tocLabelForPage(parsed.page) ?? '' };
  }

  async deleteAnnotation(annotation: { value: string; id?: string }): Promise<unknown> {
    const key = annotation.id ? `hl:${annotation.id}` : annotation.value;
    const ann = this.annotations.get(key);
    this.annotations.delete(key);
    if (ann) this.paintPageAnnotations(ann.page + 1);
    return null;
  }

  async search(
    query: string,
    onResult: (r: { cfi: string; excerpt: string; tocLabel: string }) => void
  ): Promise<void> {
    if (!this.doc) return;
    this.clearSearch();
    const q = query.toLowerCase();
    for (let p = 1; p <= this.doc.numPages; p++) {
      const page = await this.doc.getPage(p);
      const tc = await page.getTextContent();
      // Join items with space like renderPage does (approx: text layer joins similarly)
      const text = tc.items
        .map((it: any) => (typeof it.str === 'string' ? it.str : ''))
        .join(' ');
      let from = 0;
      const lower = text.toLowerCase();
      let idx: number;
      while ((idx = lower.indexOf(q, from)) !== -1) {
        const start = idx;
        const end = idx + query.length;
        const before = text.slice(Math.max(0, start - 60), start);
        const match = text.slice(start, end);
        const after = text.slice(end, end + 60);
        onResult({
          cfi: pdfLocation(p - 1, start, end),
          excerpt: `…${before}${match}${after}…`,
          tocLabel: this.tocLabelForPage(p - 1) ?? `Page ${p}`,
        });
        const list = this.searchMarks.get(p - 1) ?? [];
        list.push({ start, end });
        this.searchMarks.set(p - 1, list);
        from = end;
        if (list.length > 40) break;
      }
      if (this.searchMarks.get(p - 1)) this.paintPageAnnotations(p);
      if (this.destroyed) break;
    }
  }

  clearSearch(): void {
    this.searchMarks.clear();
    for (const pn of this.pages.keys()) this.paintPageAnnotations(pn);
  }

  getCFI(index: number, range?: Range): string {
    if (range) {
      const entry = this.pages.get(index + 1);
      if (entry) {
        const offsets = this.rangeToTextOffsets(entry, range);
        if (offsets) return pdfLocation(index, offsets.start, offsets.end);
      }
    }
    return pdfLocation(index);
  }

  setStyles(css: string): void {
    // PDF ignores typographic settings; PdfRenderer applies the dark-mode
    // filter on the wrapper. We only honor fonts for fallback text.
    void css;
  }

  /** Dark-mode inversion filter applied to page wrappers. */
  setDarkFilter(enabled: boolean) {
    for (const entry of this.pages.values()) {
      entry.wrapper.style.filter = enabled ? 'invert(1) hue-rotate(180deg)' : '';
    }
    this.scrollEl.style.background = enabled ? '#000' : '';
  }

  private handleResize() {
    if (this.destroyed) return;
    // Re-render visible pages at new width; simplest: mark rendered pages dirty.
    for (const entry of this.pages.values()) {
      if (entry.rendered) {
        entry.rendered = false;
        entry.textLayerEl.innerHTML = '';
        void this.renderPage(entry.pageNumber);
      }
    }
    // Page heights change with width, so re-center the visible page.
    if (this.mode === 'paginated') this.centerCurrentPage();
  }

  destroy(): void {
    this.destroyed = true;
    window.clearTimeout(this.resizeTimer);
    (this as any)._ro?.disconnect?.();
    this.observer?.disconnect();
    (this.doc as any)?.destroy?.();
    this.container.innerHTML = '';
    this.pages.clear();
  }

  get numPages(): number {
    return this.doc?.numPages ?? 0;
  }
  get currentPageIndex(): number {
    return this.currentPage;
  }
}

function outlineToToc(outline: any[] | null): EngineTocItem[] {
  if (!outline) return [];
  const convert = (items: any[]): EngineTocItem[] =>
    items.map((item) => ({
      label: typeof item.title === 'string' ? item.title : 'Section',
      href: destToLocation(item.dest),
      subitems: item.items?.length ? convert(item.items) : undefined,
    }));
  return convert(outline);
}

function destToLocation(dest: any): string {
  // dest is resolved by pdf.js to an array like [pageRef, {name:'XYZ'}, ...]
  // The page ref needs getPageIndex — handled lazily in search/progress
  // by storing the raw page number when numeric.
  try {
    if (Array.isArray(dest) && dest.length > 0) {
      const first = dest[0];
      if (typeof first === 'number') return pdfLocation(first);
      if (first && typeof first === 'object' && 'num' in first) {
        return pdfLocation(Number((first as any).num) - 1);
      }
    }
  } catch {
    /* ignore */
  }
  return pdfLocation(0);
}

export async function extractPdfMetadata(file: Blob): Promise<{
  title?: string;
  author?: string;
  toc: EngineTocItem[];
  coverBlob?: Blob | null;
}> {
  const data = await file.arrayBuffer();
  const task = pdfjsLib.getDocument({
    data,
    wasmUrl: `${window.location.origin}/wasm/`,
  });
  const doc = await task.promise;
  try {
    const meta = await doc.getMetadata().catch(() => null);
    const info: any = (meta as any)?.info ?? {};
    const outline = await doc.getOutline().catch(() => null);
    // Resolve outline destinations to page numbers properly.
    const toc = await resolveOutline(doc, outline);
    let coverBlob: Blob | null = null;
    try {
      const page = await doc.getPage(1);
      const viewport = page.getViewport({ scale: 0.6 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvas, canvasContext: ctx, viewport } as any).promise;
        coverBlob = await new Promise<Blob | null>((res) =>
          canvas.toBlob((b) => res(b), 'image/jpeg', 0.8)
        );
      }
    } catch {
      coverBlob = null;
    }
    return {
      title: typeof info.Title === 'string' ? info.Title : undefined,
      author: typeof info.Author === 'string' ? info.Author : undefined,
      toc,
      coverBlob,
    };
  } finally {
    await (doc as any).destroy?.();
    await task.destroy?.().catch(() => {});
  }
}

async function resolveOutline(doc: pdfjsLib.PDFDocumentProxy, outline: any): Promise<EngineTocItem[]> {
  if (!outline) return [];
  const convert = async (items: any[]): Promise<EngineTocItem[]> => {
    const out: EngineTocItem[] = [];
    for (const item of items) {
      let page0 = 0;
      try {
        const dest = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest;
        if (Array.isArray(dest) && dest.length > 0) {
          const ref = dest[0];
          if (typeof ref === 'number') page0 = ref;
          else if (ref && typeof ref === 'object') {
            page0 = await doc.getPageIndex(ref as any);
          }
        }
      } catch {
        page0 = 0;
      }
      out.push({
        label: typeof item.title === 'string' ? item.title : 'Section',
        href: pdfLocation(page0),
        subitems: item.items?.length ? await convert(item.items) : undefined,
      });
    }
    return out;
  };
  return convert(outline);
}
