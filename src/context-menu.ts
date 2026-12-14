import { Menu, Notice, Platform, TFile } from 'obsidian';

import PDFPlus from 'main';
import { PDFOutlineItem, PDFOutlines } from 'lib/outlines';
import { PDFOutlineMoveModal, PDFOutlineTitleModal, PDFComposerModal } from 'modals';
import { PDFOutlineTreeNode, PDFViewerChild } from 'typings';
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

export async function showContextMenuAtSelection(plugin: PDFPlus, child: PDFViewerChild, selection: Selection) {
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

    const menu = new PDFPlusContextMenu(plugin, child);
    await menu.addItems();
    if (!menu.items.length) return;
    child.clearEphemeralUI();
    plugin.shownMenus.forEach((menu) => menu.hide());
    menu.showAtPosition({ x, y }, doc);
}

export const onThumbnailContextMenu = (plugin: PDFPlus, child: PDFViewerChild, evt: MouseEvent): void => {
    const { lib } = plugin;

    const node = evt.targetNode;
    if (node && node.instanceOf(HTMLElement) && node.hasClass('thumbnail') && node.dataset.pageNumber !== undefined) {
        const pageNumber = parseInt(node.dataset.pageNumber);
        if (Number.isNaN(pageNumber)) return;

        const link = child.getMarkdownLink(`#page=${pageNumber}`, child.getPageLinkAlias(pageNumber));
        const pageView = child.getPage(pageNumber);
        const pageLabel = pageView.pageLabel ?? ('' + pageNumber);
        const pageCount = child.pdfViewer.pagesCount;
        const title = ('' + pageNumber === pageLabel)
            ? `Copy link to page ${pageNumber}`
            : `Copy link to page ${pageLabel} (${pageNumber}/${pageCount})`;
        const menu = new Menu()
            .addItem((item) => {
                item.setTitle(title)
                    .setIcon('lucide-copy')
                    .onClick(() => {
                        (evt.view ?? activeWindow).navigator.clipboard.writeText(link);
                        const file = child.file;
                        if (file) plugin.lastCopiedDestInfo = { file, destArray: [pageNumber - 1, 'XYZ', null, null, null] };
                    });
            });

        if (lib.isEditable(child)) {
            menu.addItem((item) => {
                item.setTitle('Insert page before this page')
                    .setIcon('lucide-plus')
                    .onClick(() => {
                        const file = child.file;
                        if (!file) {
                            new Notice(`${plugin.manifest.name}: Failed to insert the page.`);
                            return;
                        }
                        lib.commands._insertPage(file, pageNumber, pageNumber);
                    });
            })
                .addItem((item) => {
                    item.setTitle('Insert page after this page')
                        .setIcon('lucide-plus')
                        .onClick(() => {
                            const file = child.file;
                            if (!file) {
                                new Notice(`${plugin.manifest.name}: Failed to insert the page.`);
                                return;
                            }
                            lib.commands._insertPage(file, pageNumber + 1, pageNumber);
                        });
                })
                .addItem((item) => {
                    item.setTitle('Delete page')
                        .setIcon('lucide-trash')
                        .onClick(() => {
                            const file = child.file;
                            if (!file) {
                                new Notice(`${plugin.manifest.name}: Failed to delete the page.`);
                                return;
                            }
                            lib.commands._deletePage(file, pageNumber);
                        });
                })
                .addItem((item) => {
                    item.setTitle('Extract page to new file')
                        .setIcon('lucide-file-output')
                        .onClick(() => {
                            const file = child.file;
                            if (!file) {
                                new Notice(`${plugin.manifest.name}: Failed to extract the page.`);
                                return;
                            }
                            lib.commands._extractPage(file, pageNumber);
                        });

                })
                .addItem((item) => {
                    item.setTitle('Divide document at this page')
                        .setIcon('lucide-split-square-vertical')
                        .onClick(() => {
                            const file = child.file;
                            if (!file) {
                                new Notice(`${plugin.manifest.name}: Failed to divide the document.`);
                                return;
                            }
                            lib.commands._dividePDF(file, pageNumber);
                        });
                });
        }

        menu.showAtMouseEvent(evt);
    }
};

// TODO: split into smaller methods
export const onOutlineItemContextMenu = (plugin: PDFPlus, child: PDFViewerChild, file: TFile, item: PDFOutlineTreeNode, evt: MouseEvent) => {
    const { app, lib } = plugin;

    if (child.pdfViewer.isEmbed) evt.preventDefault();

    const itemTitle = lib.toSingleLine(item.item.title);
    const title = itemTitle
        ? `Copy link to "${itemTitle.length <= 40 ? itemTitle : itemTitle.slice(0, 39).trim() + '…'}"`
        : 'Copy link to section';

    const menu = new Menu()
        .addItem((menuItem) => {
            menuItem
                .setTitle(title)
                .setIcon('lucide-copy')
                .onClick(async () => {
                    const evaluated = await lib.copyLink.getTextToCopyForOutlineItem(child, file, item);
                    (evt.view ?? activeWindow).navigator.clipboard.writeText(evaluated);

                    const dest = item.item.dest;
                    if (typeof dest === 'string') {
                        plugin.lastCopiedDestInfo = { file, destName: dest };
                    } else {
                        const pageNumber = await item.getPageNumber();
                        const destArray = lib.normalizePDFJsDestArray(dest, pageNumber);
                        plugin.lastCopiedDestInfo = { file, destArray };
                    }
                });
        });

    if (lib.isEditable(child)) {
        menu.addItem((menuItem) => {
            menuItem
                .setTitle('Add subitem')
                .setIcon('lucide-plus')
                .onClick(() => {
                    new PDFOutlineTitleModal(plugin, 'Add subitem to outline')
                        .ask()
                        .then(async ({ title }) => {
                            const view = lib.getPDFViewFromChild(child);
                            if (view) {
                                const state = view.getState();
                                const destArray = lib.viewStateToDestArray(state, true);
                                if (destArray) {
                                    await PDFOutlines.findAndProcessOutlineItem(item, (outlineItem) => {
                                        outlineItem
                                            .createChild(title, destArray)
                                            .updateCountForAllAncestors();
                                        outlineItem
                                            .sortChildren();
                                    }, file, plugin);
                                    return;
                                }
                            }
                            new Notice(`${plugin.manifest.name}: Failed to add the subitem.`);
                        });
                });
        })
            .addItem((menuItem) => {
                menuItem
                    .setTitle('Rename...')
                    .setIcon('lucide-pencil')
                    .onClick(() => {
                        new PDFOutlineTitleModal(plugin, 'Rename outline item')
                            .presetTitle(item.item.title)
                            .ask()
                            .then(async ({ title }) => {
                                await PDFOutlines.findAndProcessOutlineItem(item, (outlineItem) => {
                                    outlineItem.title = title;
                                }, file, plugin);
                            });
                    });
            })
            .addItem((menuItem) => {
                menuItem
                    .setTitle('Move item to...')
                    .setIcon('lucide-folder-tree')
                    .onClick(async () => {
                        const outlines = await PDFOutlines.fromFile(file, plugin);
                        const itemToMove = await outlines.findPDFjsOutlineTreeNode(item);

                        if (!itemToMove) {
                            new Notice(`${plugin.manifest.name}: Failed to load the PDF document.`);
                            return;
                        }

                        new PDFOutlineMoveModal(outlines, itemToMove)
                            .askDestination()
                            .then(async (destItem) => {
                                destItem.appendChild(itemToMove);
                                destItem.sortChildren();
                                const buffer = await outlines.doc.save();
                                await app.vault.modifyBinary(file, buffer);
                            });
                    });
            })
            .addItem((menuItem) => {
                menuItem
                    .setTitle('Delete')
                    .setIcon('lucide-trash')
                    .onClick(async () => {
                        // For future reference, child === item.owner.viewer
                        await PDFOutlines.findAndProcessOutlineItem(item, (outlineItem) => {
                            // Remove the found outline item from the tree
                            outlineItem.remove();
                            outlineItem.updateCountForAllAncestors();
                        }, file, plugin);
                    });

            })
            .addItem((menuItem) => {
                menuItem
                    .setTitle('Extract to new file')
                    .setIcon('lucide-file-output')
                    .onClick(async () => {
                        const { lib, settings } = plugin;

                        const outlines = await PDFOutlines.fromFile(file, plugin);
                        const found = await outlines.findPDFjsOutlineTreeNode(item);

                        if (!found) {
                            new Notice(`${plugin.manifest.name}: Failed to process the outline item.`);
                            return;
                        }

                        const { doc } = outlines;

                        const dest = found.getExplicitDestination();
                        const pageNumber = dest ? dest[0] + 1 : null;

                        // Find the starting page number of the next section
                        let nextPageNumber: number | null = null;

                        let itemWithNextSibling: PDFOutlineItem = found;

                        while (!itemWithNextSibling.nextSibling && itemWithNextSibling.parent) {
                            itemWithNextSibling = itemWithNextSibling.parent;
                        }

                        const nextItem = itemWithNextSibling.nextSibling;

                        if (nextItem) {
                            const nextDest = nextItem.getExplicitDestination();
                            if (nextDest) {
                                nextPageNumber = nextDest[0] + 1;
                            }
                        } else {
                            nextPageNumber = doc.getPageCount() + 1;
                        }

                        if (pageNumber === null || nextPageNumber === null) {
                            new Notice(`${plugin.manifest.name}: Failed to fetch page numbers from the outline item.`);
                            return;
                        }

                        if (pageNumber > nextPageNumber) {
                            new Notice(`${plugin.manifest.name}: The page numbers are invalid: the beginning of this section is page ${pageNumber}, whereas the next section starts at page ${nextPageNumber}.`);
                            return;
                        }

                        if (pageNumber === nextPageNumber) {
                            nextPageNumber = pageNumber + 1;
                        }

                        const dstPath = lib.getAvailablePathForCopy(file);

                        new PDFComposerModal(
                            plugin,
                            settings.askPageLabelUpdateWhenExtractPage,
                            settings.pageLabelUpdateWhenExtractPage,
                            settings.askExtractPageInPlace,
                            settings.extractPageInPlace
                        )
                            .ask()
                            .then((keepLabels, inPlace) => {
                                lib.composer.extractPages(file, { from: pageNumber, to: nextPageNumber! - 1 }, dstPath, false, keepLabels, inPlace)
                                    .then(async (file) => {
                                        if (!file) {
                                            new Notice(`${plugin.manifest.name}: Failed to extract section from PDF.`);
                                            return;
                                        }
                                        if (settings.openAfterExtractPages) {
                                            const leaf = lib.workspace.getLeaf(settings.howToOpenExtractedPDF);
                                            await leaf.openFile(file);
                                            await lib.workspace.revealLeaf(leaf);
                                        }
                                    });
                            });
                    });
            });
    }

    menu.showAtMouseEvent(evt);
};


export const onOutlineContextMenu = (plugin: PDFPlus, child: PDFViewerChild, file: TFile, evt: MouseEvent) => {
    const { lib } = plugin;

    if (lib.isEditable(child)) {
        new Menu()
            .addItem((menuItem) => {
                menuItem
                    .setTitle('Add top-level item')
                    .setIcon('lucide-plus')
                    .onClick(() => {
                        new PDFOutlineTitleModal(plugin, 'Add item to outline')
                            .ask()
                            .then(async ({ title }) => {
                                const view = lib.getPDFViewFromChild(child);
                                if (view) {
                                    const state = view.getState();
                                    const destArray = lib.viewStateToDestArray(state, true);
                                    if (destArray) {
                                        await PDFOutlines.processOutlineRoot((root) => {
                                            root.createChild(title, destArray)
                                                .updateCountForAllAncestors();
                                            root.sortChildren();
                                        }, file, plugin);
                                        return;
                                    }
                                }
                                new Notice(`${plugin.manifest.name}: Failed to add the item.`);
                            });
                    });
            })
            .showAtMouseEvent(evt);
    }
};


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

    /** "Annotate" and the "Target notes" submenu. */
    private addAnnotateItems(onClick: () => any) {
        const file = this.child.file;
        if (!file) return;

        this.addItem((item) => {
            item.setSection('annotate')
                .setTitle('Annotate')
                .setIcon('lucide-notebook-pen')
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
                        navigator.clipboard.writeText(this.settings.copyAsSingleLine ? selectedText : (selectionObj?.toString() ?? ''));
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

        app.workspace.trigger('pdf-menu', this, {
            pageNumber,
            selection: selectedText,
            annot
        });
    }
}


export const onBacklinkVisualizerContextMenu = (evt: MouseEvent, visualizer: PDFViewerBacklinkVisualizer, cache: PDFBacklinkCache) => {
    if (evt.defaultPrevented) return;
    if (activeWindow.getSelection()?.toString()) return;

    const { lib, settings, child } = visualizer;

    if (cache.page) {
        const pageView = child.getPage(cache.page);
        const annot = child.getAnnotationFromEvt(pageView, evt);
        if (annot) return;
    }

    const oldColor = cache.getColor();
    const oldColorName = oldColor?.type === 'name' ? oldColor.name : undefined;

    const menu = new Menu().addSections(['copy', 'color', 'image']);

    if (oldColor) {
        menu.addItem((item) => {
            item.setSection('color')
                .setTitle(`Unset color`)
                .setIcon('lucide-palette')
                .onClick(() => {
                    lib.composer.linkUpdater.updateLinkColor(cache.refCache, cache.sourcePath, null);
                });
        });
    }

    for (const colorName of Object.keys(settings.colors)) {
        if (colorName.toLowerCase() !== oldColorName?.toLowerCase()) {
            menu.addItem((item) => {
                item.setSection('color')
                    .setTitle(`Change color to "${colorName}"`)
                    .setIcon('lucide-palette')
                    .onClick(() => {
                        lib.composer.linkUpdater.updateLinkColor(cache.refCache, cache.sourcePath, { type: 'name', name: colorName });
                    });
            });
        }
    }

    // if (cache.page) {
    //     const pageNumber = cache.page;

    //     let text = '';
    //     if (cache.selection) {
    //         const pageView = child.getPage(pageNumber);
    //         const textContentItems = pageView.textLayer?.textContentItems;
    //         if (textContentItems) {
    //             const { beginIndex, beginOffset, endIndex, endOffset } = cache.selection;
    //             text = lib.getSelectedText(textContentItems, beginIndex, beginOffset, endIndex, endOffset);    
    //         }
    //     }

    //     menu.addItem((item) => {
    //         item.setSection('copy')
    //             .setTitle('Copy the same link')
    //             .setIcon('lucide-copy')
    //             .onClick(() => {
    //                 const { actionIndex, displayTextFormatIndex } = lib.getColorPaletteOptions();
    //                 const { subpath } = parseLinktext(cache.refCache.link);
    //                 const color = cache.getColor();
    //                 const evaluated = lib.copyLink.getTextToCopy(
    //                     child,
    //                     settings.copyCommands[actionIndex].template,
    //                     settings.displayTextFormats[displayTextFormatIndex].template,
    //                     file, pageNumber, subpath, text, 
    //                     (color && color.type === 'name') ? color.name : ''                        
    //                 );
    //                 navigator.clipboard.writeText(evaluated);
    //             });
    //     });
    // }

    if (cache.page && cache.FitR) {
        const page = child.getPage(cache.page).pdfPage;
        const { left, bottom, right, top } = cache.FitR!;

        menu.addItem((item) => {
            item.setSection('image')
                .setTitle('Copy as image')
                .setIcon('lucide-image')
                .onClick(() => {
                    const blobPromise = lib.pdfPageToImageArrayBuffer(page, {
                        type: 'image/png',
                        encoderOptions: 1.0,
                        cropRect: [left, bottom, right, top]
                    }).then((buffer) => {
                        return new Blob([buffer], { type: 'image/png' });
                    });

                    navigator.clipboard.write([
                        new ClipboardItem({ 'image/png': blobPromise })
                    ]);
                });
        });
    }

    menu.showAtMouseEvent(evt);
    evt.preventDefault();
};
