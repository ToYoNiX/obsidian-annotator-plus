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
 * A contextmenu event from a finger (a phone, or a touch screen on desktop):
 * - A long press on the selected text opens the menu for the selection.
 * - A long press on other text only selects it, so the selection can be adjusted with the handles.
 * - A long press elsewhere opens "Annotate region", unless text is selected.
 * - Anything else is ignored, e.g. Android's request for a menu when a selection handle is let go.
 */
export function onTouchLongPress(plugin: PDFPlus, child: PDFViewerChild, evt: MouseEvent) {
    // A highlight showed its color menu
    if (evt.defaultPrevented) return;

    // Android opens its own Copy/Share bar for the selection only if this event isn't canceled
    evt.preventDefault();

    const press = getLongPress(plugin, evt);
    if (!press || press.on === 'text') return;

    // The long press replaced the selection with the word under the finger, or the nearest text
    // (the text layer covers the whole page), so put back the selection from before it
    setSelection(evt.doc, press.selection);
    if (press.on === 'selection' || !press.selection) showContextMenu(plugin, child, evt);
}

/**
 * The long press a contextmenu event comes from, or null if it doesn't come from one.
 * A long press fires the event while the finger is still down; Android also fires it after
 * a selection handle is let go, when no finger is on the page.
 */
function getLongPress(plugin: PDFPlus, evt: MouseEvent) {
    const press = plugin.press;
    // A long press takes 0.4 to 1.5 seconds, depending on the system settings
    if (!press || Date.now() - press.time > 2000) return null;

    const { clientX: x, clientY: y } = evt;
    // A fingertip isn't precise
    const margin = 6;
    const onSelection = press.selection && Array.from(press.selection.getClientRects()).some((rect) =>
        x >= rect.left - margin && x <= rect.right + margin && y >= rect.top - margin && y <= rect.bottom + margin);
    const onText = evt.doc.elementsFromPoint(x, y).some((el) => el.closest('.textLayerNode'));

    return {
        selection: press.selection,
        on: onSelection ? 'selection' : onText ? 'text' : 'blank',
    } as const;
}

function setSelection(doc: Document, range: Range | null) {
    const selection = doc.getSelection();
    selection?.removeAllRanges();
    if (range) selection?.addRange(range);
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

    // Right-clicking or long-pressing selected text opens the menu for the selection.
    // A touch contextmenu that isn't a long press is left to onTouchLongPress, which ignores it.
    const touch = lib.plugin.isTouchInteraction(evt);
    const press = touch ? getLongPress(lib.plugin, evt) : null;
    if (touch ? !press || press.on === 'selection' : activeWindow.getSelection()?.toString()) return;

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

    // Undo the word the long press selected
    if (press) setSelection(evt.doc, press.selection);
    menu.showAtMouseEvent(evt);
    evt.preventDefault();
};
