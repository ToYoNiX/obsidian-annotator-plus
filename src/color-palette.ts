import { Notice, Platform, setIcon, setTooltip } from 'obsidian';

import PDFPlus from 'main';
import { isHexString } from 'utils';
import { PDFViewerChild } from 'typings';
import { PDFPlusComponent } from 'lib/component';


export type ColorPaletteState = Pick<ColorPalette, 'selectedColorName' | 'actionIndex' | 'displayTextFormatIndex' | 'writeFile'>;

export class ColorPalette extends PDFPlusComponent {
    static readonly CLS = 'pdf-plus-color-palette';
    /** Maps a paletteEl to the corresponding ColorPalette instance */
    static elInstanceMap = new Map<HTMLElement, ColorPalette>();

    child: PDFViewerChild;

    toolbarLeftEl: HTMLElement;

    spacerEl: HTMLElement | null;
    paletteEl: HTMLElement | null;
    itemEls: HTMLElement[];
    statusContainerEl: HTMLElement | null;
    statusEl: HTMLElement | null;
    importButtonEl: HTMLElement | null;

    /** The state of a color palette is specified by a 4-tuple consisting of the following. */
    selectedColorName: string | null;
    actionIndex: number;
    displayTextFormatIndex: number;
    writeFile: boolean;

    constructor(plugin: PDFPlus, child: PDFViewerChild, toolbarLeftEl: HTMLElement) {
        super(plugin);
        this.child = child;
        this.toolbarLeftEl = toolbarLeftEl;

        this.spacerEl = null;
        this.paletteEl = null;
        this.itemEls = [];
        this.statusContainerEl = null;
        this.statusEl = null;
        this.importButtonEl = null;

        this.selectedColorName = null;
        this.actionIndex = plugin.settings.defaultColorPaletteActionIndex;
        this.displayTextFormatIndex = plugin.settings.defaultDisplayTextFormatIndex;
        // Annotator Plus never writes highlights into the PDF file
        this.writeFile = false;
    }

    onload() {
        this.toolbarLeftEl.querySelectorAll<HTMLElement>('.' + ColorPalette.CLS).forEach((el) => {
            ColorPalette.elInstanceMap.get(el)?.unload();
        });

        if (!this.plugin.settings.colorPaletteInEmbedToolbar && this.toolbarLeftEl.closest('.pdf-embed')) return;

        this.spacerEl = this.toolbarLeftEl.createDiv('pdf-toolbar-spacer');
        this.paletteEl = this.toolbarLeftEl.createDiv(ColorPalette.CLS);
        ColorPalette.elInstanceMap.set(this.paletteEl, this);

        // Annotator Plus: the toolbar only picks the color that "Annotate" uses
        for (const [name, color] of Object.entries(this.plugin.settings.colors)) {
            this.addItem(this.paletteEl, name, color);
        }
        this.setActiveItem(this.plugin.getDefaultAnnotationColor());

        if (this.child.isFileExternal) {
            this.addImportButton(this.paletteEl);
        }

        this.statusContainerEl = this.paletteEl.createDiv('pdf-plus-color-palette-status-container');
        this.statusEl = this.statusContainerEl.createSpan('pdf-plus-color-palette-status');

        this.registerEvent(this.plugin.on('color-palette-state-change', ({ source }) => {
            if (source !== this) this.syncTo(source);
        }));
    }

    onunload() {
        this.spacerEl?.remove();
        if (this.paletteEl) {
            this.paletteEl.remove();
            ColorPalette.elInstanceMap.delete(this.paletteEl);
        }
    }

    addItem(paletteEl: HTMLElement, name: string | null, color: string) {
        if (name && !isHexString(color)) return;

        const itemEl = paletteEl.createDiv({
            cls: [ColorPalette.CLS + '-item', 'clickable-icon'],
            attr: name ? { 'data-highlight-color': name.toLowerCase() } : undefined
        });
        this.itemEls.push(itemEl);

        itemEl.createDiv(ColorPalette.CLS + '-item-inner');
        if (name) setTooltip(itemEl, name);

        // Listen to pointerup, not click, to prevent the selection from being cleared before the handler is called on mobile devices.
        itemEl.addEventListener('pointerup', (evt) => this.onItemPointerUp(itemEl, name, evt));
    }

    onItemPointerUp(itemEl: HTMLElement, name: string | null, evt: MouseEvent) {
        const colorChanged = !itemEl.hasClass('is-active');
        this.setActiveItem(name);

        if (colorChanged) {
            this.plugin.trigger('color-palette-state-change', { source: this });
        }

        // Keep the text selection so that it can be annotated with the new color
        evt.preventDefault();
    }

    setActiveItem(name: string | null) {
        this.selectedColorName = name ? name.toLowerCase() : null;
        this.itemEls.forEach((el) => {
            el.toggleClass('is-active', this.selectedColorName === el.dataset.highlightColor || (this.selectedColorName === null && el.dataset.highlightColor === undefined));
        });
    }

    setActionIndex(newIndex: number) {
        this.actionIndex = newIndex;
    }

    setDisplayTextFormatIndex(newIndex: number) {
        this.displayTextFormatIndex = newIndex;
    }

    addImportButton(paletteEl: HTMLElement) {
        this.removeImportButton();

        this.importButtonEl = paletteEl.createDiv('clickable-icon', (el) => {
            setIcon(el, 'lucide-import');
            setTooltip(el, `Import external PDF into vault`);
            el.addEventListener('click', () => {
                this.importFile();
            });
        });

    }

    removeImportButton() {
        this.importButtonEl?.remove();
        this.importButtonEl = null;
    }

    async importFile() {
        const url = this.child.externalFileUrl;
        const file = this.child.file;
        if (!url || !file) return;

        if (!Platform.isDesktopApp && url.startsWith(Platform.resourcePathPrefix)) {
            new Notice(`${this.plugin.manifest.name}: Importing local PDFs outside the vault is supported only on the desktop app.`);
            return;
        }

        const res = await fetch(url);
        if (res.ok) {
            const buffer = await res.arrayBuffer();
            await this.app.vault.modifyBinary(file, buffer);

            this.removeImportButton();
            new Notice(`${this.plugin.manifest.name}: Successfully imported the PDF file into the vault.`);
            return;
        }

        new Notice(`${this.plugin.manifest.name}: Import failed. Response status: ${res.status}`);
    }

    setWriteFile(value: boolean) {
        this.writeFile = value;
    }

    setStatus(text: string, durationMs: number) {
        if (this.plugin.settings.showStatusInToolbar && this.statusEl) {
            this.statusEl.setText(text);
            if (durationMs > 0) {
                setTimeout(() => {
                    if (this.statusEl?.getText() === text) {
                        this.statusEl.setText('');
                    }
                }, durationMs);
            }
        }
    }

    getState(): ColorPaletteState {
        return {
            selectedColorName: this.selectedColorName,
            actionIndex: this.actionIndex,
            displayTextFormatIndex: this.displayTextFormatIndex,
            writeFile: this.writeFile
        };
    }

    setState(state: Partial<ColorPaletteState>) {
        if (typeof state.selectedColorName === 'string') this.setActiveItem(state.selectedColorName);
        if (typeof state.actionIndex === 'number') this.setActionIndex(state.actionIndex);
        if (typeof state.displayTextFormatIndex === 'number') this.setDisplayTextFormatIndex(state.displayTextFormatIndex);
        if (typeof state.writeFile === 'boolean') this.setWriteFile(state.writeFile);
    }

    getColorName(): string | null {
        const state = this.getState();
        return state.selectedColorName;
    }

    getCopyFormat(): string {
        const state = this.getState();
        return this.plugin.settings.copyCommands[state.actionIndex].template;
    }

    getDisplayTextFormat(): string {
        const state = this.getState();
        return this.plugin.settings.displayTextFormats[state.displayTextFormatIndex].template;
    }

    syncTo(palette: ColorPalette) {
        const state: Partial<ColorPaletteState> = palette.getState();

        if (!this.plugin.settings.syncColorPaletteItem) {
            delete state.selectedColorName;
        }
        if (!this.plugin.settings.syncColorPaletteAction) {
            delete state.actionIndex;
        }
        if (!this.plugin.settings.syncDisplayTextFormat) {
            delete state.displayTextFormatIndex;
        }
        if (!this.plugin.settings.syncWriteFileToggle) {
            delete state.writeFile;
        }

        this.setState(state);
    }
}
