import { Component, Notice } from 'obsidian';

import PDFPlus from 'main';
import { PDFViewerChild, Rect } from 'typings';
import { isTargetHTMLElement } from 'utils';


/** Drags shorter than this (in pixels) count as a tap, which cancels. */
const MIN_DRAG_PX = 6;

/** The selector running in each viewer, so that starting it twice does nothing. */
const activeSelectors = new WeakMap<PDFViewerChild, RegionSelector>();

/**
 * Annotator Plus: lets the user drag a rectangle over a PDF page, like a screenshot tool.
 * Esc, a tap or a click without dragging cancels. Works with a mouse, a pen and a touch screen.
 */
export class RegionSelector extends Component {
    private notice: Notice | null = null;

    constructor(public plugin: PDFPlus, public child: PDFViewerChild, public onSelect: (page: number, rect: Rect) => any) {
        super();
    }

    /** Starts selecting a region in the given viewer, unless it is already doing so. */
    static start(plugin: PDFPlus, child: PDFViewerChild, onSelect: (page: number, rect: Rect) => any) {
        if (activeSelectors.has(child)) return;
        const containerEl = child.pdfViewer.dom?.viewerContainerEl;
        if (!containerEl) return;
        plugin.addChild(new RegionSelector(plugin, child, onSelect));
    }

    onload() {
        const containerEl = this.child.pdfViewer.dom!.viewerContainerEl;
        const doc = containerEl.doc;

        activeSelectors.set(this.child, this);
        this.register(() => activeSelectors.delete(this.child));

        containerEl.addClass('annotator-plus-region-mode');
        this.register(() => containerEl.removeClass('annotator-plus-region-mode'));
        doc.getSelection()?.empty();

        this.notice = new Notice('Drag over the page to annotate that region. Press Esc or tap to cancel.', 0);
        this.register(() => this.notice?.hide());

        // Capture phase, so that text selection and the highlight handlers never see these events.
        this.registerDomEvent(containerEl, 'pointerdown', (evt) => this.onPointerDown(evt), { capture: true });
        // On phones, keep a sideways drag from opening the sidebars (Obsidian's swipe gestures)
        for (const type of ['touchstart', 'touchmove'] as const) {
            this.registerDomEvent(containerEl, type, (evt) => evt.stopPropagation(), { capture: true });
        }
        this.registerDomEvent(containerEl, 'contextmenu', (evt) => {
            evt.preventDefault();
            evt.stopPropagation();
        }, { capture: true });
        this.registerDomEvent(doc, 'keydown', (evt) => {
            if (evt.key === 'Escape') {
                evt.preventDefault();
                evt.stopPropagation();
                this.cancel();
            }
        }, { capture: true });

        // Leaving the PDF (closing it, opening another file) cancels
        this.registerEvent(this.plugin.app.workspace.on('layout-change', () => {
            if (!containerEl.isShown()) this.cancel();
        }));
    }

    cancel() {
        this.plugin.removeChild(this);
    }

    private onPointerDown(evt: PointerEvent) {
        if (evt.pointerType === 'mouse' && evt.button !== 0) return;

        evt.preventDefault();
        evt.stopPropagation();

        const pageEl = isTargetHTMLElement(evt, evt.target) ? evt.target.closest<HTMLElement>('.page[data-page-number]') : null;
        if (!pageEl) {
            this.cancel();
            return;
        }

        const pageNumber = Number(pageEl.dataset.pageNumber);
        const pageView = this.child.getPage(pageNumber);
        if (!pageView?.viewport) {
            this.cancel();
            return;
        }

        // Position inside the page content, in the page's CSS pixels
        const toPagePoint = (e: PointerEvent) => {
            const box = pageEl.getBoundingClientRect();
            // Differs from 1 only if the page is scaled with a CSS transform
            const scale = pageEl.offsetWidth ? box.width / pageEl.offsetWidth : 1;
            const x = (e.clientX - box.left) / scale - pageEl.clientLeft;
            const y = (e.clientY - box.top) / scale - pageEl.clientTop;
            return {
                x: Math.min(Math.max(x, 0), pageEl.clientWidth),
                y: Math.min(Math.max(y, 0), pageEl.clientHeight),
            };
        };

        const start = toPagePoint(evt);
        let end = start;
        const boxEl = pageEl.createDiv('annotator-plus-region-box');
        const draw = () => {
            boxEl.setCssStyles({
                left: `${Math.min(start.x, end.x) + pageEl.clientLeft}px`,
                top: `${Math.min(start.y, end.y) + pageEl.clientTop}px`,
                width: `${Math.abs(end.x - start.x)}px`,
                height: `${Math.abs(end.y - start.y)}px`,
            });
        };
        draw();

        pageEl.setPointerCapture(evt.pointerId);

        const onMove = (e: PointerEvent) => {
            if (e.pointerId !== evt.pointerId) return;
            e.preventDefault();
            end = toPagePoint(e);
            draw();
        };

        const onUp = (e: PointerEvent) => {
            if (e.pointerId !== evt.pointerId) return;
            pageEl.removeEventListener('pointermove', onMove);
            pageEl.removeEventListener('pointerup', onUp);
            pageEl.removeEventListener('pointercancel', onUp);
            boxEl.remove();

            // Cancelled with Esc during the drag
            if (activeSelectors.get(this.child) !== this) return;

            if (e.type === 'pointercancel'
                || Math.abs(end.x - start.x) < MIN_DRAG_PX
                || Math.abs(end.y - start.y) < MIN_DRAG_PX) {
                this.cancel();
                return;
            }

            // CSS pixels of the page -> PDF coordinates
            const ratio = pageView.viewport.width / pageEl.clientWidth;
            const [x1, y1] = pageView.viewport.convertToPdfPoint(start.x * ratio, start.y * ratio);
            const [x2, y2] = pageView.viewport.convertToPdfPoint(end.x * ratio, end.y * ratio);
            const rect = window.pdfjsLib.Util.normalizeRect([x1, y1, x2, y2]).map(Math.round) as Rect;

            this.cancel();
            this.onSelect(pageNumber, rect);
        };

        pageEl.addEventListener('pointermove', onMove);
        pageEl.addEventListener('pointerup', onUp);
        pageEl.addEventListener('pointercancel', onUp);
    }
}
