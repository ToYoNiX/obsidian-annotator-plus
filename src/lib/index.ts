import { App, Component, EditableFileView, FileView, MarkdownView, TFile, TextFileView, View, requestUrl } from 'obsidian';
import { PDFDocumentProxy } from 'pdfjs-dist';

import PDFPlus from 'main';
import { ColorPalette } from 'color-palette';
import { copyLinkLib } from './copy-link';
import { AnnotateLib } from './annotate';
import { HighlightLib } from './highlights';
import { WorkspaceLib } from './workspace-lib';
import { encodeLinktext, isVersionNewerThan, toSingleLine } from 'utils';
import { PDFPlusCommands } from './commands';
import { PDFLinkUpdater } from './link-updater';
import { NameTree } from './name-or-number-trees';
import { PDFNamedDestinations } from './destinations';
import { AnnotationElement, CanvasView, DestArray, EventBus, ObsidianViewer, PDFPageView, PDFView, PDFViewExtraState, PDFViewerChild, PDFJsDestArray, PDFViewer, PDFEmbed, PDFViewState, PDFFindBar, PDFSearchSettings, PDFJsEventMap, BacklinkView, ExcalidrawView } from 'typings';
import * as utils from 'utils';


export class PDFPlusLib {
    app: App;
    plugin: PDFPlus;

    /** Sub-modules */
    commands: PDFPlusCommands;
    copyLink: copyLinkLib;
    annotate: AnnotateLib;
    highlight: HighlightLib;
    workspace: WorkspaceLib;
    linkUpdater: PDFLinkUpdater;

    utils = utils;


    /** PDF-LIB helper classes */
    NameTree = NameTree;
    PDFNamedDestinations = PDFNamedDestinations;

    constructor(plugin: PDFPlus) {
        this.app = plugin.app;
        this.plugin = plugin;

        this.commands = new PDFPlusCommands(plugin);
        this.copyLink = new copyLinkLib(plugin);
        this.annotate = new AnnotateLib(plugin);
        this.highlight = new HighlightLib(plugin);
        this.workspace = new WorkspaceLib(plugin);
        this.linkUpdater = new PDFLinkUpdater(plugin);
    }

    /** 
     * @param component A component such that the callback is unregistered when the component is unloaded, or `null` if the callback should be called only once.
     */
    registerPDFEvent<K extends keyof PDFJsEventMap>(name: K, eventBus: EventBus, component: Component | null, callback: (data: PDFJsEventMap[K]) => any) {
        const listener = async (data: any) => {
            await callback(data);
            if (!component) eventBus.off(name, listener);
        };
        component?.register(() => eventBus.off(name, listener));
        eventBus.on(name, listener);
    }

    /** 
     * Register a callback executed when the PDFPageView for a page is ready.
     * This happens before the text layer and the annotation layer are ready.
     * Note that PDF rendering is "lazy"; a page view is not prepared until the page is scrolled into view.
     * 
     * @param component A component such that the callback is unregistered when the component is unloaded, or `null` if the callback should be called only once.
     */
    onPageReady(viewer: ObsidianViewer, component: Component | null, cb: (pageNumber: number, pageView: PDFPageView, newlyRendered: boolean) => any) {
        viewer.pdfViewer?._pages
            .forEach((pageView, pageIndex) => {
                cb(pageIndex + 1, pageView, false); // page number is 1-based
            });
        this.registerPDFEvent('pagerendered', viewer.eventBus, component, (data: { source: PDFPageView, pageNumber: number }) => {
            cb(data.pageNumber, data.source, true);
        });
    }

    /** 
     * Register a callback executed when the text layer for a page gets rendered. 
     * 
     * @param component A component such that the callback is unregistered when the component is unloaded, or `null` if the callback should be called only once.
     */
    onTextLayerReady(viewer: ObsidianViewer, component: Component | null, cb: (pageNumber: number, pageView: PDFPageView, newlyRendered: boolean) => any) {
        viewer.pdfViewer?._pages
            .forEach((pageView, pageIndex) => {
                if (pageView.textLayer) {
                    cb(pageIndex + 1, pageView, false); // page number is 1-based
                }
            });
        this.registerPDFEvent('textlayerrendered', viewer.eventBus, component, (data: { source: PDFPageView, pageNumber: number }) => {
            cb(data.pageNumber, data.source, true);
        });
    }

    /** 
     * Register a callback executed when the annotation layer for a page gets rendered. 
     * 
     * @param component A component such that the callback is unregistered when the component is unloaded, or `null` if the callback should be called only once.
     */
    onAnnotationLayerReady(viewer: ObsidianViewer, component: Component | null, cb: (pageNumber: number, pageView: PDFPageView, newlyRendered: boolean) => any) {
        viewer.pdfViewer?._pages
            .forEach((pageView, pageIndex) => {
                if (pageView.annotationLayer) {
                    cb(pageIndex + 1, pageView, false); // page number is 1-based
                }
            });
        this.registerPDFEvent('annotationlayerrendered', viewer.eventBus, component, (data: { source: PDFPageView, pageNumber: number }) => {
            cb(data.pageNumber, data.source, true);
        });
    }

    applyPDFViewStateToViewer(pdfViewer: PDFViewer, state: PDFViewExtraState) {
        const applyState = () => {
            if (typeof state.left === 'number' && typeof state.top === 'number' && typeof state.zoom === 'number') {
                pdfViewer.scrollPageIntoView({ pageNumber: state.page, destArray: [state.page, { name: 'XYZ' }, state.left, state.top, state.zoom] });
            } else {
                pdfViewer.currentPageNumber = state.page;
            }
        };

        if (pdfViewer.pagesCount) { // pages are already loaded
            applyState();
        } else { // pages are not loaded yet (this is the case typically when opening a different file)
            this.registerPDFEvent('pagesloaded', pdfViewer.eventBus, null, () => applyState());
        }
    }

    getPageElAssociatedWithNode(node: Node) {
        const el = node.instanceOf(HTMLElement) ? node : node.parentElement;
        if (!el) return null;
        const pageEl = el.closest('.page');
        if (!pageEl || !(pageEl.instanceOf(HTMLElement))) return null;
        return pageEl;
    }

    getPageElFromSelection(selection: Selection) {
        const range = selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
        return range ? this.getPageElAssociatedWithNode(range.startContainer) : null;
    }

    getToolbarAssociatedWithNode(node: Node) {
        const el = node.instanceOf(HTMLElement) ? node : node.parentElement;
        if (!el) return null;
        const containerEl = el.closest('.pdf-container');
        const toolbarEl = containerEl?.previousElementSibling;
        if (toolbarEl && toolbarEl.hasClass('pdf-toolbar')) {
            return toolbarEl;
        }

        return null;
    }

    getColorPaletteAssociatedWithNode(node: Node) {
        const toolbarEl = this.getToolbarAssociatedWithNode(node);
        if (!toolbarEl) return null;
        const paletteEl = toolbarEl.querySelector<HTMLElement>('.' + ColorPalette.CLS);
        if (!paletteEl) return null;

        return ColorPalette.elInstanceMap.get(paletteEl) ?? null;
    }

    getColorPaletteAssociatedWithSelection() {
        const selection = activeWindow.getSelection();

        if (selection && selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            return this.getColorPaletteAssociatedWithNode(range.startContainer);
        }

        return null;
    }

    getColorPaletteFromChild(child: PDFViewerChild): ColorPalette | null {
        const viewrEl = child.pdfViewer.dom?.viewerEl;
        if (viewrEl) return this.getColorPaletteAssociatedWithNode(viewrEl);
        return null;
    }

    getPDFViewerChildAssociatedWithNode(node: Node) {
        let child: PDFViewerChild | undefined;

        const el = node.instanceOf(HTMLElement) ? node : node.parentElement;
        if (el) {
            const pdfContainerEl = el.closest<HTMLElement>('.pdf-container');
            if (pdfContainerEl) {
                child = this.plugin.pdfViewerChildren.get(pdfContainerEl);
            }
        }

        if (!child) {
            this.workspace.iteratePDFViewerChild((c) => {
                if (!child && c.containerEl.contains(node)) {
                    child = c;
                }
            });
        }

        return child ?? null;
    }

    /** 
     * Convert a destination name (see the PDF spec (PDF 32000-1:2008), 12.3.2.3 "Named Destinations")
     * into a subpath of the form `#page=<pageNumber>&offset=<left>,<top>,<zoom>`.
     * 
     * For how Obsidian handles the "offset" parameter, see the PDFViewerChild.prototype.applySubpath method 
     * in Obsidian's app.js.
     * 
     * The rule is:
     * - `offset` is a comma-separated list of three (or two) numbers, representing the "left", "top", and "zoom" parameters.
     * - If "left" is omitted, then only the "top" parameter is used and the destination is treated as "[page /FitBH top]".
     *   - What is "FitBH"? Well, Table 151 in the PDF spec says: 
     *     > "Display the page designated by page, with the vertical coordinate top positioned at the top edge of
     *       the window and the contents of the page magnified just enough to fit the entire width of its bounding box
     *       within the window. 
     *     > A null value for top specifies that the current value of that parameter shall be retained unchanged."
     * - Otherwise, the destination is treated as "[page /XYZ left top zoom]".
     *   - According to the PDF spec, "XYZ" means:
     *     > "Display the page designated by page, with the coordinates (left, top) positioned at the upper-left corner of
     *       the window and the contents of the page magnified by the factor zoom. 
     *     > A null value for any of the parameters left, top, or zoom specifies that the current value of that parameter
     *       shall be retained unchanged. A zoom value of 0 has the same meaning as a null value."
     */
    async destIdToSubpath(destId: string, doc: PDFDocumentProxy) {
        const dest = await doc.getDestination(destId) as PDFJsDestArray;
        if (!dest) return null;
        return this.pdfJsDestArrayToSubpath(dest, doc);
    }

    async pdfJsDestArrayToSubpath(dest: PDFJsDestArray, doc: PDFDocumentProxy) {
        const page = await doc.getPageIndex(dest[0]);
        return this.destArrayToSubpath(this.normalizePDFJsDestArray(dest, page + 1));
    }

    /**
     * 
     * @param dest 
     * @param pageNumber 1-based page number
     */
    normalizePDFJsDestArray(dest: PDFJsDestArray, pageNumber: number): DestArray {
        return [
            pageNumber - 1,
            dest[1].name,
            ...dest
                .slice(2) as (number | null)[]
            // .filter((param: number | null): param is number => typeof param === 'number')
        ];
    }

    /**
     * page: a 0-based page number
     * destType.name: Obsidian only supports "XYZ" and "FitBH"
     */
    destArrayToSubpath(destArray: DestArray) {
        const pageNumber = destArray[0];

        let top = '';
        let left = '';
        let zoom = '';

        if (destArray[1] === 'XYZ') {
            if (typeof destArray[2] === 'number') left += Math.round(destArray[2]);
            if (typeof destArray[3] === 'number') top += Math.round(destArray[3]);
            // Obsidian recognizes the `offset` parameter as "FitBH" if the third parameter is omitted.
            // from the PDF spec: "A zoom value of 0 has the same meaning as a null value."
            zoom = '' + Math.round((destArray[4] ?? 0) * 100) / 100;
        } else if (destArray[1] === 'FitBH') {
            if (typeof destArray[2] === 'number') top += destArray[2];
        }

        const subpath = `#page=${pageNumber + 1}&offset=${left},${top},${zoom}`;

        return subpath;
    }

    viewStateToSubpath(state: PDFViewState, fitBH: boolean = false) {
        if (typeof state.left === 'number' && typeof state.top === 'number') {
            let subpath = `#page=${state.page}`;
            if (fitBH) { // Destination type = "FitBH"
                subpath += `&offset=,${state.top},`;
            } else { // Destination type = "XYZ"
                subpath += `&offset=${state.left},${state.top},${state.zoom ?? 0}`;
            }
            return subpath;
        }
        return null;
    }

    getAnnotationInfoFromAnnotationElement(annot: AnnotationElement) {
        return {
            page: annot.parent.page.pageNumber,
            id: annot.data.id,
        };
    }

    getAnnotationInfoFromPopupEl(popupEl: HTMLElement) {
        if (!popupEl.matches('.popupWrapper[data-annotation-id]')) return null;

        const pageEl = popupEl.closest<HTMLElement>('div.page');
        if (!pageEl || pageEl.dataset.pageNumber === undefined) return null;
        const page = +pageEl.dataset.pageNumber;

        const id = popupEl.dataset.annotationId;
        if (id === undefined) return null;

        return { page, id };
    }

    registerGlobalDomEvent<K extends keyof DocumentEventMap>(component: Component, type: K, callback: (this: HTMLElement, ev: DocumentEventMap[K]) => any, options?: boolean | AddEventListenerOptions): void {
        component.registerDomEvent(document, type, callback, options);

        this.app.workspace.onLayoutReady(() => {
            // For the currently opened windows
            const windows = new Set<Window>();
            this.app.workspace.iterateAllLeaves((leaf) => {
                const win = leaf.getContainer().win;
                if (win !== window) windows.add(win);
            });

            windows.forEach((window) => {
                component.registerDomEvent(window.document, type, callback, options);
            });

            // For windows opened in the future
            component.registerEvent(this.app.workspace.on('window-open', (win, window) => {
                component.registerDomEvent(window.document, type, callback, options);
            }));
        });
    }

    /**
     * The same as `app.fileManager.generateMarkdownLink()`, but before Obsidian 1.7, it did not respect
     * the `alias` parameter for non-markdown files.
     * This function fixes that issue. Other than that, it is the same as the original function.
     * 
     * Note that this problem has been fixed in Obsidian 1.7. However, it will make sense to keep using this
     * function for make this plugin work for older versions of Obsidian without an extra `requireApiVersion` check.
     */
    generateMarkdownLink(file: TFile, sourcePath: string, subpath?: string, alias?: string) {
        const app = this.app;
        const useMarkdownLinks = app.vault.getConfig('useMarkdownLinks');
        const useWikilinks = !useMarkdownLinks;
        const linkpath = app.metadataCache.fileToLinktext(file, sourcePath, useWikilinks);
        let linktext = linkpath + (subpath || '');
        if (file.path === sourcePath && subpath) linktext = subpath;
        let nonEmbedLink;

        if (useMarkdownLinks) {
            nonEmbedLink = '['.concat(alias || file.basename, '](').concat(encodeLinktext(linktext), ')');
        } else {
            if (alias && alias.toLowerCase() === linktext.toLowerCase()) {
                linktext = alias;
                alias = undefined;
            }
            nonEmbedLink = alias
                ? '[['.concat(linktext, '|').concat(alias, ']]')
                : '[['.concat(linktext, ']]');
        }

        return 'md' !== file.extension ? '!' + nonEmbedLink : nonEmbedLink;
    }

    getPDFView(activeOnly: boolean = false): PDFView | null {
        const activeView = this.workspace.getActivePDFView();
        if (activeView) return activeView;
        if (!activeOnly) {
            let pdfView: PDFView | undefined;
            this.app.workspace.iterateAllLeaves((leaf) => {
                if (this.isPDFView(leaf.view)) pdfView = leaf.view;
            });
            if (pdfView) return pdfView;
        }
        return null;
    }

    getPDFEmbedsInComponent(component: Component, firstOnly: boolean): PDFEmbed[] {
        const embeds: PDFEmbed[] = [];
        // It is not enough to look through the direct children of the component.
        // We have to recurse through all descendants in order to capture PDF embeds
        // in an embedded markdown file inside another markdown file, or those embedded in
        // a canvas text node, etc.
        utils.walkDescendantComponents(component, (child) => {
            if (firstOnly && embeds.length) return false;

            if (this.isPDFEmbed(child)) {
                embeds.push(child);
                return false;
            }
        });
        return embeds;
    }

    getPDFEmbedInMarkdownView(view: MarkdownView): PDFEmbed | null {
        return this.getPDFEmbedsInComponent(view.currentMode as unknown as Component, true).first() ?? null;
    }

    getAllPDFEmbedsInMarkdownView(view: MarkdownView): PDFEmbed[] {
        return this.getPDFEmbedsInComponent(view.currentMode as unknown as Component, false);
    }

    getPDFEmbedInCanvasView(view: CanvasView): PDFEmbed | null {
        const nodes = Array.from(view.canvas.nodes.values());
        for (const node of nodes) {
            if ('child' in node && node.child instanceof Component) {
                const embeds = this.getPDFEmbedsInComponent(node.child, true);
                if (embeds.length) return embeds[0];
            }
        }
        return null;
    }

    getAllPDFEmbedsInCanvasView(view: CanvasView): PDFEmbed[] {
        return Array.from(view.canvas.nodes.values())
            .flatMap((node) => {
                if ('child' in node && node.child instanceof Component) {
                    return this.getPDFEmbedsInComponent(node.child, false);
                }
                return [];
            });
    }

    getPDFEmbedInExcalidrawView(view: ExcalidrawView): PDFEmbed | null {
        for (const ref of view.embeddableLeafRefs.values()) {
            const node = ref.node;
            if (!node) continue;
            if ('child' in node && node.child instanceof Component) {
                const embeds = this.getPDFEmbedsInComponent(node.child, true);
                if (embeds.length) return embeds[0];
            }
        }
        return null;
    }

    getAllPDFEmbedsInExcalidrawView(view: ExcalidrawView): PDFEmbed[] {
        return Array.from(view.embeddableLeafRefs.values())
            .flatMap((ref) => {
                const node = ref.node;
                if (!node) return [];
                if ('child' in node && node.child instanceof Component) {
                    return this.getPDFEmbedsInComponent(node.child, false);
                }
                return [];
            });
    }

    getPDFEmbedInActiveView(): PDFEmbed | null {
        const markdownView = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (markdownView) {
            const embed = this.getPDFEmbedInMarkdownView(markdownView);
            if (embed) return embed;
        }
        const canvas = this.workspace.getActiveCanvasView();
        if (canvas) {
            const embed = this.getPDFEmbedInCanvasView(canvas);
            if (embed) return embed;
        }
        const excalidraw = this.workspace.getActiveExcalidrawView();
        if (excalidraw) {
            const embed = this.getPDFEmbedInExcalidrawView(excalidraw);
            if (embed) return embed;
        }
        return null;
    }

    /** Get an instance of Obsidian's built-in PDFEmbed. */
    getPDFEmbed(activeOnly: boolean = false): PDFEmbed | null {
        const activeEmbed = this.getPDFEmbedInActiveView();
        if (activeEmbed) return activeEmbed;
        if (!activeOnly) {
            let pdfEmbed: PDFEmbed | null = null;
            this.app.workspace.iterateAllLeaves((leaf) => {
                if (pdfEmbed) return;

                const view = leaf.view;

                // We should not use view.getViewType() here because it cannot detect deferred views.
                if (view instanceof MarkdownView) {
                    pdfEmbed = this.getPDFEmbedInMarkdownView(view);
                } else if (this.isCanvasView(view)) {
                    pdfEmbed = this.getPDFEmbedInCanvasView(view);
                } else if (this.isExcalidrawView(view)) {
                    pdfEmbed = this.getPDFEmbedInExcalidrawView(view);
                }
            });
            if (pdfEmbed) return pdfEmbed;
        }
        return null;
    }

    getPDFViewerComponent(activeOnly: boolean = false) {
        return (this.getPDFView(activeOnly) ?? this.getPDFEmbed())?.viewer;
    }

    getPDFViewerChild(activeOnly: boolean = false) {
        return this.getPDFViewerComponent(activeOnly)?.child;
    }

    getObsidianViewer(activeOnly: boolean = false) {
        return this.getPDFViewerChild(activeOnly)?.pdfViewer;
    }

    getPDFViewer(activeOnly: boolean = false) {
        return this.getObsidianViewer(activeOnly)?.pdfViewer;
    }

    getToolbar(activeOnly: boolean = false) {
        return this.getPDFViewerChild(activeOnly)?.toolbar;
    }

    getPage(activeOnly: boolean = false) {
        const viewer = this.getPDFViewer(activeOnly);
        if (viewer) {
            return viewer.getPageView(viewer.currentPageNumber - 1);
        }
        return null;
    }

    getAnnotation(id: string) {
        return this.getPage(true)?.annotationLayer?.annotationLayer.getAnnotation(id);
    }

    search(findBar: PDFFindBar, query: string, settings?: Partial<PDFSearchSettings>, findPrevious?: boolean) {
        findBar.showSearch();
        findBar.searchComponent.setValue(query);

        Object.assign(findBar.searchSettings, settings);
        findBar.dispatchEvent('', findPrevious);

        // Update the search settings UI accordingly
        this.updateSearchSettingsUI(findBar);
    }

    updateSearchSettingsUI(findBar: PDFFindBar) {
        const toggleEls = findBar.settingsEl.querySelectorAll<HTMLElement>('div.checkbox-container');
        const highlightAllToggleEl = toggleEls[0];
        const matchDiacriticsToggleEl = toggleEls[1];
        const entireWordToggleEl = toggleEls[2];
        const caseSensitiveToggleIconEl = findBar.searchComponent.containerEl.querySelector('.input-right-decorator.clickable-icon');

        if (highlightAllToggleEl) highlightAllToggleEl.toggleClass('is-enabled', findBar.searchSettings.highlightAll);
        if (matchDiacriticsToggleEl) matchDiacriticsToggleEl.toggleClass('is-enabled', findBar.searchSettings.matchDiacritics);
        if (entireWordToggleEl) entireWordToggleEl.toggleClass('is-enabled', findBar.searchSettings.entireWord);
        if (caseSensitiveToggleIconEl) caseSensitiveToggleIconEl.toggleClass('is-active', findBar.searchSettings.caseSensitive);
    }

    isPDFView(view: View): view is PDFView {
        if (this.plugin.classes.PDFView) {
            return view instanceof this.plugin.classes.PDFView;
        }
        // The instanceof check is necessary for correctly handling DeferredView.
        return view instanceof EditableFileView && view.getViewType() === 'pdf';
    }

    isPDFEmbed(embed: any): embed is PDFEmbed {
        return 'loadFile' in embed
            && 'file' in embed
            && 'containerEl' in embed
            && embed.file instanceof TFile
            && embed.file.extension === 'pdf'
            && embed.containerEl.instanceOf(HTMLElement)
            && embed.containerEl?.matches('.pdf-embed') // additional class: "internal-embed" for embeds in markdown views, "canvas-node-content" for embeds in canvas views
            && embed instanceof Component;
    }

    isCanvasView(view: View): view is CanvasView {
        // The instanceof check is necessary for correctly handling DeferredView.
        return view instanceof TextFileView && view.getViewType() === 'canvas' && 'canvas' in view;
    }

    isBacklinkView(view: View): view is BacklinkView {
        // The instanceof check is necessary for correctly handling DeferredView.
        return view instanceof FileView && view.getViewType() === 'backlink';
    }

    isExcalidrawView(view: View): view is ExcalidrawView {
        // The instanceof check is necessary for correctly handling DeferredView.
        return view instanceof TextFileView && view.getViewType() === 'excalidraw';
    }

    /** Process (possibly) multiline strings cleverly to convert it into a single line string. */
    toSingleLine(str: string): string {
        return toSingleLine(str, this.plugin.settings.removeWhitespaceBetweenCJChars);
    }

    async checkForUpdates(options?: {
        /** Update only if a new version was released more than or equal to this many hours ago. */
        minHoursSinceRelease?: number;
        /** Override the current version defined in the manifest for debugging purposes. */
        currentVersion?: string;
    }): Promise<{
        success: boolean;
        shouldUpdate: boolean;
        detail: string;
    }> {
        const { result: response, error: requestError } = await tryCatchAsync(requestUrl({
            url: 'https://api.github.com/repos/ToYoNiX/obsidian-annotator-plus/releases?per_page=10&page=1',
            headers: {
                accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28',
            }
        }));
        if (requestError || response.status !== 200) {
            if (requestError) {
                console.error(requestError);
            }
            return {
                success: false,
                shouldUpdate: false,
                detail: 'Failed to connect to GitHub to check for updates.',
            };
        }

        const { result: releases, error: jsonError } = tryCatchSync(() => response.json as Array<{
            tag_name: string;
            prerelease: boolean;
            draft: boolean;
            published_at: string;
            body: string;
        }>);
        if (jsonError) {
            console.error(jsonError);
            return {
                success: false,
                shouldUpdate: false,
                detail: 'Failed to parse JSON releases from GitHub.',
            };
        }
        if (!Array.isArray(releases) || releases.length === 0) {
            return {
                success: false,
                shouldUpdate: false,
                detail: 'No releases found on GitHub.',
            };
        }

        releases.sort((a, b) => {
            return new Date(b.published_at).getTime() - new Date(a.published_at).getTime();
        });

        const currentVersion = options?.currentVersion ?? this.plugin.manifest.version;

        const newerReleases = releases.filter((release) => {
            return !release.prerelease && !release.draft && isVersionNewerThan(release.tag_name, currentVersion);
        });
        if (newerReleases.length === 0) {
            return {
                success: true,
                shouldUpdate: false,
                detail: 'Already up-to-date.',
            };
        }

        // If there is a new release whose release note starts with `<!-- important -->`,
        // we should update no matter how new it is.
        const requiresImmediateUpdate = newerReleases.some((release) => {
            const firstLineOfLatestReleaseNote = release.body.split('\n')[0];
            return /^\s*<!--\s*important\s*-->\s*$/.test(firstLineOfLatestReleaseNote);
        });
        if (requiresImmediateUpdate) {
            return {
                success: true,
                shouldUpdate: true,
                detail: 'There is a newer version that should be updated to immediately.',
            };
        }

        // Otherwise, we should update if the new release is more than `minHoursSinceRelease` hours old.
        const nextRelease = newerReleases.last()!;
        const hoursSinceNextRelease = (new Date().getTime() - new Date(nextRelease.published_at).getTime()) / (1000 * 60 * 60);
        const minHoursSinceRelease = options?.minHoursSinceRelease ?? 24;
        if (hoursSinceNextRelease < minHoursSinceRelease) {
            return {
                success: true,
                shouldUpdate: false,
                detail: `There is a newer version, but it was released less than ${minHoursSinceRelease} hours ago.`,
            };
        }

        return {
            success: true,
            shouldUpdate: true,
            detail: `There is a newer version released ${hoursSinceNextRelease.toFixed(1)} hours ago.`,
        };
    }
}

type TaskResult<T, E = Error> = {
    result: T;
    error: null;
} | {
    result: null;
    error: E;
};

function tryCatchSync<T, E = Error>(task: () => T): TaskResult<T, E> {
    try {
        const result = task();
        return { result, error: null };
    } catch (error) {
        return { result: null, error: error as E };
    }
}

async function tryCatchAsync<T, E = Error>(task: Promise<T>): Promise<TaskResult<T, E>> {
    try {
        const result = await task;
        return { result, error: null };
    } catch (error) {
        return { result: null, error: error as E };
    }
}
