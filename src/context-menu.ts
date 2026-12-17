import { Menu, Platform } from 'obsidian';
import { COLORS } from 'settings';

import PDFPlus from 'main';
import { PDFViewerChild } from 'typings';
import { PDFViewerBacklinkVisualizer } from 'backlink-visualizer';
import { PDFBacklinkCache } from 'lib/pdf-backlink-index';


export const onContextMenu = async (plugin: PDFPlus, child: PDFViewerChild, evt: MouseEvent): Promise<void> => {
    if (!child.palette) return;

    // take from app.js
    if (Platform.isDesktopApp) {
        // Use window.electron, not evt.win.electron to avoid issues in secondary windows
        // See https://github.com/RyotaUshio/obsidian-pdf-plus/issues/168
        const electron = window.electron;

        if (electron && evt.isTrusted) {
            evt.stopPropagation();
            evt.stopImmediatePropagation();
            await new Promise((resolve) => {
                // wait up to 1 sec
                const timer = evt.win.setTimeout(() => resolve(null), 1000);
                electron!.ipcRenderer.once('context-menu', (n, r) => {
                    evt.win.clearTimeout(timer);
                    resolve(r);
                });
                electron!.ipcRenderer.send('context-menu');
            });
        }
    }

    if (!evt.defaultPrevented) {
        await showContextMenu(plugin, child, evt);
    }
};

export async function showContextMenu(plugin: PDFPlus, child: PDFViewerChild, evt: MouseEvent) {
    const menu = await PDFPlusContextMenu.fromMouseEvent(plugin, child, evt);
    if (!menu.items.length) return;

    child.clearEphemeralUI();
    menu.showAtMouseEvent(evt);
    if (child.pdfViewer.isEmbed) evt.preventDefault();
}

/**
 * A long press with a finger (a phone, or a touch screen on desktop).
 * On text, it only selects the text, so the selection can be adjusted with the handles.
 * Elsewhere, it opens the menu: for the selection if there is one, otherwise "Annotate region".
 */
export function onTouchLongPress(plugin: PDFPlus, child: PDFViewerChild, evt: MouseEvent) {
    // A highlight showed its color menu
    if (evt.defaultPrevented) return;

    // Android opens its own Copy/Share bar for the selection only if this event isn't canceled
    evt.preventDefault();

    if (evt.doc.elementsFromPoint(evt.clientX, evt.clientY).some((el) => el.closest('.textLayerNode'))) return;

    restoreSelectionBeforePress(plugin, evt.doc);
    showContextMenu(plugin, child, evt);
}

/**
 * A long press selects the word under the finger, or the nearest text if there is none
 * (the text layer covers the whole page). Undo that by putting back the selection from before it.
 */
function restoreSelectionBeforePress(plugin: PDFPlus, doc: Document) {
    const selection = doc.getSelection();
    selection?.removeAllRanges();
    if (plugin.selectionBeforePress) selection?.addRange(plugin.selectionBeforePress);
}

export async function showContextMenuAtSelection(plugin: PDFPlus, child: PDFViewerChild, selection: Selection, touch = false) {
    if (!selection || !selection.focusNode || selection.isCollapsed) {
        return;
    }

    const focusNode = selection.focusNode;
    const focusOffset = selection.focusOffset;

    // get the position of the head of the selection
    const doc = focusNode.doc;
    const range = doc.createRange();
    range.setStart(focusNode, focusOffset);
    range.setEnd(focusNode, focusOffset);
    const { x, y } = range.getBoundingClientRect();

    const menu = new PDFPlusContextMenu(plugin, child, touch);
    await menu.addItems();
    if (!menu.items.length) return;
    child.clearEphemeralUI();
    plugin.shownMenus.forEach((menu) => menu.hide());
    menu.showAtPosition({ x, y }, doc);
}

export class PDFPlusMenu extends Menu {
    plugin: PDFPlus;

    constructor(plugin: PDFPlus) {
        super();
        this.plugin = plugin;
    }

    get app() {
        return this.plugin.app;
    }

    get settings() {
        return this.plugin.settings;
    }

    get lib() {
        return this.plugin.lib;
    }
}

/**
 * Annotator Plus: the context menu of a PDF viewer, cut down to
 * "Annotate", "Target notes" (a submenu listing where the annotation goes) and "Copy text".
 * With nothing selected, "Annotate region" takes the place of "Annotate" (for scanned pages and figures).
 * Its width does not depend on the note names because they live in the submenu.
 */
export class PDFPlusContextMenu extends PDFPlusMenu {
    child: PDFViewerChild;
    /** Opened by a long press: use finger-friendly items. */
    touch: boolean;

    constructor(plugin: PDFPlus, child: PDFViewerChild, touch = false) {
        super(plugin);
        this.child = child;
        this.touch = touch;
        this.setUseNativeMenu(false);
        this.addSections(['annotate', 'text']);
        if (touch) this.dom.addClass('annotator-plus-touch-menu');
    }

    static async fromMouseEvent(plugin: PDFPlus, child: PDFViewerChild, evt: MouseEvent) {
        const menu = new PDFPlusContextMenu(plugin, child, plugin.isTouchInteraction(evt));
        await menu.addItems(evt);
        return menu;
    }

    get win() {
        return this.child.containerEl.win;
    }

    /** "Annotate" (or "Annotate region") and the "Target notes" submenu. */
    private addAnnotateItems(onClick: () => any, region = false) {
        const file = this.child.file;
        if (!file) return;

        this.addItem((item) => {
            item.setSection('annotate')
                .setTitle(region ? 'Annotate region' : 'Annotate')
                .setIcon(region ? 'lucide-crop' : 'lucide-notebook-pen')
                .onClick(onClick);
        });

        this.addItem((item) => {
            item.setSection('annotate')
                .setTitle('Target notes')
                .setIcon('lucide-files');
            const submenu = item.setSubmenu();
            if (this.touch) submenu.dom.addClass('annotator-plus-touch-menu');
            const targets = this.lib.annotate.getTargets(file);
            for (const note of targets) {
                submenu.addItem((noteItem) => {
                    noteItem.setTitle(note.basename).setIcon('lucide-file-text');
                });
            }
            if (!targets.length) {
                submenu.addItem((noteItem) => {
                    noteItem.setTitle('No note links to this PDF: Annotate copies instead')
                        .setDisabled(true);
                });
            }
        });
    }

    async addItems(evt?: MouseEvent) {
        const { child, lib, app } = this;
        const pdfViewer = child.pdfViewer.pdfViewer;

        const selectionObj = this.win.getSelection();
        const pageAndSelection = lib.copyLink.getPageAndTextRangeFromSelection(selectionObj)
            ?? (pdfViewer ? { page: pdfViewer.currentPageNumber } : null);
        if (!pageAndSelection) return;
        // selection is undefined when the selection spans multiple pages
        const { page: pageNumber, selection } = pageAndSelection;
        const selectedText = lib.toSingleLine(selectionObj?.toString() ?? '');

        if (selectedText) {
            if (selection) {
                this.addAnnotateItems(() => lib.annotate.annotateSelection(false));
            }

            this.addItem((item) => {
                item.setSection('text')
                    .setTitle('Copy text')
                    .setIcon('lucide-copy')
                    .onClick(() => {
                        navigator.clipboard.writeText(selectedText);
                    });
            });
        }

        // An annotation stored in the PDF file itself (e.g. a highlight made in another app)
        const pageView = child.getPage(pageNumber);
        const annot = evt && child.getAnnotationFromEvt(pageView, evt);
        if (annot && !selectedText && annot.data.subtype !== 'Link') {
            const { id } = lib.getAnnotationInfoFromAnnotationElement(annot);
            const annotatedText = await child.getAnnotatedText(pageView, id);

            this.addAnnotateItems(() => lib.annotate.annotateAnnotation(child, pageNumber, id));

            if (annotatedText) {
                this.addItem((item) => {
                    item.setSection('text')
                        .setTitle('Copy text')
                        .setIcon('lucide-copy')
                        .onClick(() => {
                            navigator.clipboard.writeText(annotatedText);
                        });
                });
            }
        }

        if (!selectedText && !(annot && annot.data.subtype !== 'Link')) {
            this.addAnnotateItems(() => lib.annotate.annotateRegion(child), true);
        }

        app.workspace.trigger('pdf-menu', this, {
            pageNumber,
            selection: selectedText,
            annot
        });
    }
}


export const onBacklinkVisualizerContextMenu = (evt: MouseEvent, visualizer: PDFViewerBacklinkVisualizer, cache: PDFBacklinkCache) => {
    if (evt.defaultPrevented) return;

    const { lib, child } = visualizer;

    // Right-clicking selected text opens the menu for the selection.
    // Not a long press: it always selects the word under the finger first.
    const touch = lib.plugin.isTouchInteraction(evt);
    if (!touch && activeWindow.getSelection()?.toString()) return;

    if (cache.page) {
        const pageView = child.getPage(cache.page);
        const annot = child.getAnnotationFromEvt(pageView, evt);
        if (annot) return;
    }

    const oldColor = cache.getColor();
    const oldColorName = oldColor?.type === 'name' ? oldColor.name : undefined;

    const menu = new Menu();

    if (oldColor) {
        menu.addItem((item) => {
            item.setSection('color')
                .setTitle(`Unset color`)
                .setIcon('lucide-palette')
                .onClick(() => {
                    lib.linkUpdater.updateLinkColor(cache.refCache, cache.sourcePath, null);
                });
        });
    }

    for (const colorName of Object.keys(COLORS)) {
        if (colorName.toLowerCase() !== oldColorName?.toLowerCase()) {
            menu.addItem((item) => {
                item.setSection('color')
                    .setTitle(`Change color to "${colorName}"`)
                    .setIcon('lucide-palette')
                    .onClick(() => {
                        lib.linkUpdater.updateLinkColor(cache.refCache, cache.sourcePath, { type: 'name', name: colorName });
                    });
            });
        }
    }

    if (touch) restoreSelectionBeforePress(lib.plugin, evt.doc);
    menu.showAtMouseEvent(evt);
    evt.preventDefault();
};
