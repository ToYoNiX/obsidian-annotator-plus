import { MarkdownView, Notice, TFile, getAllTags, getLinkpath, parseLinktext } from 'obsidian';

import { PDFPlusLibSubmodule } from './submodule';
import { PDFViewerChild, Rect } from 'typings';
import { RegionSelector } from 'region-select';
import { diffInsertion, insertUnderHeading } from 'utils/insert-under-heading';
import { subpathToParams } from 'utils';


interface AnnotationSource {
    child: PDFViewerChild;
    /** The PDF file. */
    file: TFile;
    page: number;
    /** e.g. `#page=3&selection=1,2,3,4&color=yellow` */
    subpath: string;
    text: string;
    /** The value of the `{{color}}` template variable. */
    colorName: string;
    /** For "Annotate region": the rectangle (in PDF coordinates) shown as an image in place of `{{text}}`. */
    region?: Rect;
}

type InsertResult = 'added' | 'duplicate';


/**
 * Annotator Plus: adds annotation blocks to the notes that link to a PDF via a frontmatter property (`up`).
 */
export class AnnotateLib extends PDFPlusLibSubmodule {
    statusDurationMs = 2500;

    getPropertyNames(): string[] {
        return this.settings.annotationProperties
            .split(',')
            .map((name) => name.trim())
            .filter((name) => name);
    }

    /** Whether a frontmatter link key (`up`, `up.0`, `up.1`, ...) belongs to one of the given properties. */
    private keyMatches(key: string, properties: string[]) {
        const lower = key.toLowerCase();
        return properties.some((property) => {
            const p = property.toLowerCase();
            return lower === p || lower.startsWith(p + '.');
        });
    }

    private resolveLink(link: string, sourcePath: string) {
        const { path } = parseLinktext(link);
        return this.app.metadataCache.getFirstLinkpathDest(getLinkpath(path), sourcePath);
    }

    /** Returns true if the given note links to `pdf` from one of the annotation properties. */
    noteLinksToPDF(note: TFile, pdf: TFile, properties = this.getPropertyNames()): boolean {
        const cache = this.app.metadataCache.getFileCache(note);
        if (!cache) return false;

        // Wikilinks and markdown links, e.g. `up: "[[Book.pdf]]"`
        for (const link of cache.frontmatterLinks ?? []) {
            if (this.keyMatches(link.key, properties) && this.resolveLink(link.link, note.path) === pdf) {
                return true;
            }
        }

        // Plain paths, e.g. `up: Attachments/Book.pdf`
        const frontmatter = cache.frontmatter;
        if (frontmatter) {
            for (const [key, value] of Object.entries(frontmatter)) {
                if (!this.keyMatches(key, properties)) continue;
                const values = Array.isArray(value) ? value : [value];
                for (const v of values) {
                    if (typeof v === 'string' && v && !v.includes('[[') && this.resolveLink(v.trim(), note.path) === pdf) {
                        return true;
                    }
                }
            }
        }

        return false;
    }

    /** Whether the note carries one of the excluded tags (or a tag nested under one). */
    isExcluded(note: TFile): boolean {
        const excluded = this.settings.annotationExcludeTags
            .split(',')
            .map((tag) => tag.trim().replace(/^#/, '').toLowerCase())
            .filter((tag) => tag);
        if (!excluded.length) return false;

        const cache = this.app.metadataCache.getFileCache(note);
        const tags = (cache ? getAllTags(cache) ?? [] : []).map((tag) => tag.replace(/^#/, '').toLowerCase());
        return tags.some((tag) => excluded.some((ex) => tag === ex || tag.startsWith(ex + '/')));
    }

    /** The notes that an annotation of `pdf` is added to: every note that links to it from `up`. */
    getTargets(pdf: TFile): TFile[] {
        const properties = this.getPropertyNames();
        if (!properties.length) return [];

        return this.app.vault.getMarkdownFiles()
            .filter((note) => this.noteLinksToPDF(note, pdf, properties) && !this.isExcluded(note))
            .sort((a, b) => a.path.localeCompare(b.path));
    }

    /** A string that identifies the annotated region, used to detect duplicates. */
    private getDuplicateKey(source: AnnotationSource) {
        const params = subpathToParams(source.subpath);
        const selection = params.get('selection');
        if (selection) return `page=${source.page}&selection=${selection}`;
        const annotation = params.get('annotation');
        if (annotation) return `page=${source.page}&annotation=${annotation}`;
        const rect = params.get('rect');
        if (rect) return `page=${source.page}&rect=${rect}`;
        return null;
    }

    private mentionsPDF(text: string, pdf: TFile) {
        return text.includes(pdf.basename) || text.includes(encodeURI(pdf.basename));
    }

    private computeNewData(data: string, block: string, source: AnnotationSource): { data: string, line: number } | 'duplicate' {
        const key = this.getDuplicateKey(source);
        if (key && data.includes(key) && this.mentionsPDF(data, source.file)) {
            return 'duplicate';
        }
        return insertUnderHeading(data, block, this.settings.annotationHeading);
    }

    private async insertIntoNote(note: TFile, block: string, source: AnnotationSource): Promise<InsertResult> {
        const leaf = this.lib.workspace.getExistingLeafForMarkdownFile(note);
        const view = leaf?.view instanceof MarkdownView ? leaf.view : null;

        // If the note is open in the editing view, go through the editor so that
        // unsaved changes, the cursor position and the undo history are preserved.
        if (view && view.getMode() === 'source') {
            const editor = view.editor;
            const oldData = editor.getValue();
            const computed = this.computeNewData(oldData, block, source);
            if (computed === 'duplicate') return computed;

            const insertion = diffInsertion(oldData, computed.data);
            if (insertion) {
                editor.replaceRange(insertion.text, editor.offsetToPos(insertion.offset));
            } else {
                editor.setValue(computed.data);
            }
            view.save();

            const pos = { line: computed.line, ch: 0 };
            editor.scrollIntoView({ from: pos, to: pos }, true);
            return 'added';
        }

        let result: InsertResult = 'added';
        let line = 0;
        await this.app.vault.process(note, (data) => {
            const computed = this.computeNewData(data, block, source);
            if (computed === 'duplicate') {
                result = computed;
                return data;
            }
            line = computed.line;
            return computed.data;
        });

        if (result === 'added' && view) {
            activeWindow.setTimeout(() => {
                // @ts-ignore
                view.currentMode?.applyScroll?.(line);
            }, 200);
        }

        return result;
    }

    private getBlock(source: AnnotationSource, sourcePath?: string) {
        const { child, file, page, subpath, colorName, region } = source;
        let text = source.text;
        if (region) {
            // An embed of the region, which is shown as an image of it
            const embed = this.app.fileManager.generateMarkdownLink(file, sourcePath ?? '', `#page=${page}&rect=${region.join(',')}`);
            text = embed.startsWith('!') ? embed : '!' + embed;
        }
        return this.lib.copyLink.getTextToCopy(child, this.settings.annotationTemplate, file, page, subpath, text, colorName, sourcePath);
    }

    /** Adds an annotation block to every target note. If there is none, copies the block to the clipboard instead. */
    async annotate(source: AnnotationSource) {
        const { child, file } = source;
        const palette = this.lib.getColorPaletteFromChild(child);
        const targets = this.getTargets(file);

        if (!targets.length) {
            const block = this.getBlock(source);
            await navigator.clipboard.writeText(block);
            palette?.setStatus('No linked note; copied instead', this.statusDurationMs);
            new Notice(`${this.plugin.manifest.name}: No note links to "${file.name}" in "${this.getPropertyNames().join('" or "')}". The annotation was copied to the clipboard instead.`);
            return;
        }

        const added: TFile[] = [];
        const duplicates: TFile[] = [];
        for (const note of targets) {
            try {
                const result = await this.insertIntoNote(note, this.getBlock(source, note.path), source);
                (result === 'added' ? added : duplicates).push(note);
            } catch (err) {
                console.error(err);
                new Notice(`${this.plugin.manifest.name}: Failed to add the annotation to "${note.basename}": ${err.message}`);
            }
        }

        let message: string;
        if (added.length) {
            message = added.length === 1 ? `Added to "${added[0].basename}"` : `Added to ${added.length} notes`;
        } else if (duplicates.length) {
            message = 'Already annotated';
        } else {
            message = 'Nothing was added';
        }
        palette?.setStatus(message, this.statusDurationMs);
        new Notice(`${this.plugin.manifest.name}: ${message}.`, 3000);

        if (added.length) {
            const selection = child.containerEl.win.getSelection();
            if (selection && this.lib.copyLink.getPageAndTextRangeFromSelection(selection)) {
                selection.empty();
            }
        }
    }

    /** Annotate the selected text with the color chosen in the color palette. */
    annotateSelection(checking: boolean): boolean {
        const palette = this.lib.getColorPaletteAssociatedWithSelection();
        if (!palette) return false;

        const colorName = palette.getColorName()?.toLowerCase() ?? '';
        const variables = this.lib.copyLink.getTemplateVariables(colorName ? { color: colorName } : {});
        if (!variables || !variables.text) return false;

        if (!checking) {
            const { child, file, page, subpath, text } = variables;
            this.annotate({ child, file, page, subpath, text, colorName });
        }
        return true;
    }

    /** Annotate an annotation that is stored in the PDF file itself, keeping its own color. */
    annotateAnnotation(child: PDFViewerChild, page: number, id: string) {
        const file = child.file;
        if (!file) return;

        const pageView = child.getPage(page);
        (async () => {
            const text = await child.getAnnotatedText(pageView, id);
            const annotData = pageView.annotationLayer?.annotationLayer?.getAnnotation(id)?.data
                ?? (await pageView.pdfPage.getAnnotations()).find((annot) => annot.id === id);
            const colorName = annotData?.color ? `${annotData.color[0]}, ${annotData.color[1]}, ${annotData.color[2]}` : '';
            let subpath = `#page=${page}&annotation=${id}`;
            if (annotData?.subtype === 'Square') {
                const rect = annotData.rect;
                subpath += `&rect=${rect[0]},${rect[1]},${rect[2]},${rect[3]}`;
            }
            await this.annotate({ child, file, page, subpath, text: text ?? '', colorName });
        })();
    }

    /** Let the user drag a rectangle over a page, then annotate that region with the color chosen in the color palette. */
    annotateRegion(child: PDFViewerChild) {
        const file = child.file;
        if (!file) return;

        RegionSelector.start(this.plugin, child, (page, rect) => {
            const colorName = this.lib.getColorPaletteFromChild(child)?.getColorName()?.toLowerCase() ?? '';
            let subpath = `#page=${page}&rect=${rect.join(',')}`;
            if (colorName) subpath += `&color=${colorName}`;
            this.annotate({ child, file, page, subpath, text: '', colorName, region: rect });
        });
    }
}
