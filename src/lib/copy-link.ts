import { Notice, TFile } from 'obsidian';

import { PDFPlusLibSubmodule } from './submodule';
import { PDFPlusTemplateProcessor } from 'template';
import { encodeLinktext, getOffsetInTextLayerNode, getTextLayerNode, paramsToSubpath, subpathToParams } from 'utils';
import { PDFViewerChild } from 'typings';


export class copyLinkLib extends PDFPlusLibSubmodule {
    statusDurationMs = 2000;

    getPageAndTextRangeFromSelection(selection?: Selection | null): { page: number, selection?: { beginIndex: number, beginOffset: number, endIndex: number, endOffset: number } } | null {
        selection = selection ?? activeWindow.getSelection();
        if (!selection) return null;

        const pageEl = this.lib.getPageElFromSelection(selection);
        if (!pageEl || pageEl.dataset.pageNumber === undefined) return null;

        const pageNumber = +pageEl.dataset.pageNumber;

        const range = selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
        if (range) {
            const selectionRange = this.getTextSelectionRange(pageEl, range);
            if (selectionRange) {
                return { page: pageNumber, selection: selectionRange };
            }
        }

        return { page: pageNumber };
    }

    // The same as getTextSelectionRangeStr in Obsidian's app.js, but returns an object instead of a string.
    getTextSelectionRange(pageEl: HTMLElement, range: Range) {
        if (range && !range.collapsed) {
            const startTextLayerNode = getTextLayerNode(pageEl, range.startContainer);
            const endTextLayerNode = getTextLayerNode(pageEl, range.endContainer);
            if (startTextLayerNode && endTextLayerNode) {
                const beginIndex = startTextLayerNode.dataset.idx;
                const endIndex = endTextLayerNode.dataset.idx;
                const beginOffset = getOffsetInTextLayerNode(startTextLayerNode, range.startContainer, range.startOffset);
                const endOffset = getOffsetInTextLayerNode(endTextLayerNode, range.endContainer, range.endOffset);
                if (beginIndex !== undefined && endIndex !== undefined && beginOffset !== null && endOffset !== null)
                    return {
                        beginIndex: +beginIndex - this.plugin.textDivFirstIdx,
                        beginOffset,
                        endIndex: +endIndex - this.plugin.textDivFirstIdx,
                        endOffset
                    };
            }
        }
        return null;
    }

    getTemplateVariables(subpathParams: Record<string, any>) {
        const selection = activeWindow.getSelection();
        if (!selection) return null;
        const pageEl = this.lib.getPageElFromSelection(selection);
        if (!pageEl || pageEl.dataset.pageNumber === undefined) return null;

        const child = this.lib.getPDFViewerChildAssociatedWithNode(pageEl);
        const file = child?.file;
        if (!file) return null;

        let page = +pageEl.dataset.pageNumber;
        // if there is no selected text, read the current page number from the viewer, not from the selection
        if (!selection.toString()) {
            page = child.pdfViewer.pdfViewer?.currentPageNumber ?? page;
        }

        const selectionStr = child.getTextSelectionRangeStr(pageEl);
        if (!selectionStr) return null;

        const subpath = paramsToSubpath({
            page,
            selection: selectionStr,
            ...subpathParams
        });

        return {
            child,
            file,
            subpath,
            page,
            pageCount: child.pdfViewer.pagesCount,
            pageLabel: child.getPage(page).pageLabel ?? ('' + page),
            text: this.lib.toSingleLine(selection.toString()),
        };
    }

    getLinkTemplateVariables(child: PDFViewerChild, displayTextFormat: string | undefined, file: TFile, subpath: string, page: number, text: string, comment: string, sourcePath?: string) {
        sourcePath = sourcePath ?? '';
        const link = this.app.fileManager.generateMarkdownLink(file, sourcePath, subpath).slice(1);
        let linktext = this.app.metadataCache.fileToLinktext(file, sourcePath) + subpath;
        if (this.app.vault.getConfig('useMarkdownLinks')) {
            linktext = encodeLinktext(linktext);
        }
        const display = this.getDisplayText(child, displayTextFormat, file, page, text, comment);
        // https://github.com/obsidianmd/obsidian-api/issues/154
        // const linkWithDisplay = app.fileManager.generateMarkdownLink(file, sourcePath, subpath, display).slice(1);
        const linkWithDisplay = this.lib.generateMarkdownLink(file, sourcePath, subpath, display || undefined).slice(1);

        const linkToPage = this.app.fileManager.generateMarkdownLink(file, sourcePath, `#page=${page}`).slice(1);
        // https://github.com/obsidianmd/obsidian-api/issues/154
        // const linkToPageWithDisplay = app.fileManager.generateMarkdownLink(file, sourcePath, `#page=${page}`, display).slice(1);
        const linkToPageWithDisplay = this.lib.generateMarkdownLink(file, sourcePath, `#page=${page}`, display || undefined).slice(1);

        return {
            link,
            linktext,
            display,
            linkWithDisplay,
            linkToPage,
            linkToPageWithDisplay
        };
    }

    getDisplayText(child: PDFViewerChild, displayTextFormat: string | undefined, file: TFile, page: number, text: string, comment?: string) {
        if (!displayTextFormat) {
            displayTextFormat = this.settings.displayTextFormats[this.settings.defaultDisplayTextFormatIndex].template;
        }

        try {
            return new PDFPlusTemplateProcessor(this.plugin, {
                file,
                page,
                pageCount: child.pdfViewer.pagesCount,
                pageLabel: child.getPage(page).pageLabel ?? ('' + page),
                text,
                comment: comment ?? '',
            }).evalTemplate(displayTextFormat)
                .trim();
        } catch (err) {
            console.error(err);
            new Notice(`${this.plugin.manifest.name}: Display text format is invalid. Error: ${err.message}`, 3000);
        }
    }

    /**
     * @param child 
     * @param template 
     * @param displayTextFormat 
     * @param file 
     * @param page 
     * @param subpath 
     * @param text 
     * @param colorName 
     * @param sourcePath 
     * @param comment This will be used as the `comment` template variable.
     * Assuming the subpath points to an annotation (e.g. `#page=1&annotation=123R`),
     * if this parameter is not provided, the comment will be extracted from the annotation layer.
     * This means that if the page is not loaded yet (lazy loading), the comment will not be extracted.
     * (This is necessary for making this function synchronous.)
     * Therefore, you must extract the comment by yourself beforehand and provide it as the `comment` parameter
     * if the page may not be loaded yet.
     * (See also: https://github.com/RyotaUshio/obsidian-pdf-plus/issues/260)
     * @returns 
     */
    getTextToCopy(child: PDFViewerChild, template: string, displayTextFormat: string | undefined, file: TFile, page: number, subpath: string, text: string, colorName: string, sourcePath?: string, comment?: string) {
        const pageView = child.getPage(page);

        // need refactor
        if (typeof comment !== 'string') {
            const annotationId = subpathToParams(subpath).get('annotation');
            // @ts-ignore
            comment = (typeof annotationId === 'string' && pageView?.annotationLayer?.annotationLayer?.getAnnotation(annotationId)?.data?.contentsObj?.str);
            comment = this.lib.toSingleLine(comment || '');
        }

        const processor = new PDFPlusTemplateProcessor(this.plugin, {
            file,
            page,
            pageLabel: pageView.pageLabel ?? ('' + page),
            pageCount: child.pdfViewer.pagesCount,
            text,
            comment,
            colorName,
            calloutType: this.settings.calloutType,
            ...this.lib.copyLink.getLinkTemplateVariables(child, displayTextFormat, file, subpath, page, text, comment, sourcePath)
        });

        const evaluated = processor.evalTemplate(template);
        return evaluated;
    }

    getAnnotationLinkInfo() {
        const child = this.plugin.lastAnnotationPopupChild;
        if (!child) return null;
        const popupEl = child.activeAnnotationPopupEl;
        if (!popupEl) return null;
        const copyButtonEl = popupEl.querySelector<HTMLElement>('.popupMeta div.clickable-icon:has(svg.lucide-copy)');
        if (!copyButtonEl) return null;

        const annotInfo = this.lib.getAnnotationInfoFromPopupEl(popupEl);
        if (!annotInfo) return null;

        const { page, id } = annotInfo;

        return { child, copyButtonEl, page, id };
    }

}
