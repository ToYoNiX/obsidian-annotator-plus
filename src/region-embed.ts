import { App, Component, TFile } from 'obsidian';
import { PDFDocumentProxy } from 'pdfjs-dist';

import { Embed, EmbedContext, Rect } from 'typings';


/** Longest side of a rendered region in pixels; keeps big crops from using too much memory. */
const MAX_SIZE = 2048;
/** Zoom range of the rendering: at least 2x so text stays sharp, at most 4x for small regions. */
const MIN_SCALE = 2;
const MAX_SCALE = 4;
/** Keep a PDF open this long after its last embed finished, so the other embeds of a note reuse it. */
const KEEP_OPEN_MS = 30_000;

/** The PDFs currently loaded for region embeds, by path. */
const openDocuments = new Map<string, { promise: Promise<PDFDocumentProxy>, users: number, timer?: number }>();

async function withDocument<T>(app: App, file: TFile, callback: (doc: PDFDocumentProxy) => Promise<T>): Promise<T> {
    let entry = openDocuments.get(file.path);
    if (!entry) {
        const promise = app.vault.readBinary(file).then((data) => window.pdfjsLib.getDocument({
            data,
            cMapPacked: true,
            cMapUrl: '/lib/pdfjs/cmaps/',
            standardFontDataUrl: '/lib/pdfjs/standard_fonts/',
        }).promise);
        entry = { promise, users: 0 };
        openDocuments.set(file.path, entry);
        // Don't keep a failed load around
        promise.catch(() => openDocuments.delete(file.path));
    }

    entry.users++;
    window.clearTimeout(entry.timer);
    try {
        return await callback(await entry.promise);
    } finally {
        const current = entry;
        if (--current.users === 0) {
            current.timer = window.setTimeout(() => {
                if (openDocuments.get(file.path) === current) openDocuments.delete(file.path);
                current.promise.then((doc) => doc.destroy());
            }, KEEP_OPEN_MS);
        }
    }
}

/** Renders the `rect` of a PDF page (in PDF coordinates) to a PNG data URL. */
async function renderRegion(app: App, file: TFile, pageNumber: number, rect: Rect): Promise<string> {
    return withDocument(app, file, async (doc) => {
        const page = await doc.getPage(pageNumber);
        const [left, bottom, right, top] = window.pdfjsLib.Util.normalizeRect(rect);
        const scale = Math.max(MIN_SCALE, Math.min(MAX_SIZE / Math.max(right - left, top - bottom, 1), MAX_SCALE));

        // Shift the viewport so that the region starts at the canvas origin; this also handles rotated pages.
        const [x1, y1, x2, y2] = page.getViewport({ scale }).convertToViewportRectangle([left, bottom, right, top]);
        const viewport = page.getViewport({ scale, offsetX: -Math.min(x1, x2), offsetY: -Math.min(y1, y2) });

        const canvas = createEl('canvas');
        canvas.width = Math.max(1, Math.round(Math.abs(x2 - x1)));
        canvas.height = Math.max(1, Math.round(Math.abs(y2 - y1)));
        const canvasContext = canvas.getContext('2d')!;
        await page.render({ canvas, canvasContext, viewport } as Parameters<typeof page.render>[0]).promise;
        page.cleanup();

        return canvas.toDataURL('image/png');
    });
}

/**
 * Annotator Plus: shows `![[file.pdf#page=3&rect=l,b,r,t]]` as an image of that part of the page,
 * like a screenshot. Region annotations use it for pages that are scanned images without text.
 */
export class PDFRegionEmbed extends Component implements Embed {
    app: App;
    containerEl: HTMLElement;

    constructor(ctx: EmbedContext, public file: TFile, public pageNumber: number, public rect: Rect) {
        super();
        this.app = ctx.app;
        this.containerEl = ctx.containerEl;
        this.containerEl.addClass('annotator-plus-region-embed');
    }

    async loadFile() {
        try {
            const src = await renderRegion(this.app, this.file, this.pageNumber, this.rect);
            this.containerEl.empty();
            this.containerEl.createEl('img', { attr: { src, alt: `${this.file.basename}, p.${this.pageNumber}` } });
        } catch (err) {
            console.error(err);
            this.containerEl.empty();
            this.containerEl.createDiv({ cls: 'annotator-plus-region-embed-error', text: `Could not render page ${this.pageNumber} of "${this.file.name}".` });
        }
    }
}
