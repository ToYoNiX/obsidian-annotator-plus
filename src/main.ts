import { Constructor, EventRef, Events, Keymap, Menu, Notice, Platform, Plugin, SettingTab, apiVersion, loadPdfJs, requireApiVersion } from 'obsidian';

import { patchPDFView, patchPDFInternals, patchBacklink, patchWorkspace, patchPagePreview, patchPDFInternalFromPDFEmbed, patchMenu } from 'patchers';
import { PDFPlusLib } from 'lib';
import { ColorPalette } from 'color-palette';
import { DomManager } from 'dom-manager';
import { COLORS, DEFAULT_SETTINGS, PDFPlusSettings, PDFPlusSettingTab, isPDFPlusSettingsKey } from 'settings';
import { subpathToParams, isTargetHTMLElement } from 'utils';
import { PDFEmbed, PDFView, PDFViewerChild, PDFViewerComponent, Rect } from 'typings';
import { PDFRegionEmbed } from 'region-embed';
import { InstallerVersionModal } from 'modals';
import { PDFInternalLinkPostProcessor, PDFOutlineItemPostProcessor, PDFThumbnailItemPostProcessor } from 'post-process';


export default class PDFPlus extends Plugin {
	/** The core internal API. Not intended to be used by other plugins. */
	lib: PDFPlusLib = new PDFPlusLib(this);
	/** User's preferences. */
	settings: PDFPlusSettings;
	/** The plugin setting tab. */
	settingTab: PDFPlusSettingTab;
	events: Events = new Events();
	/** Manages DOMs and event handlers introduced by this plugin. */
	domManager: DomManager;
	/** Annotator Plus (like PDF++) relies on monkey-patching several aspects of Obsidian's internals. This property keeps track of the patching status (succeeded or not). */
	patchStatus = {
		workspace: false,
		pagePreview: false,
		pdfView: false,
		pdfInternals: false,
		backlink: false
	};
	/** 
	 * When no PDF view or PDF embed is opened at the moment the plugin is loaded, the PDF internals will
	 * patched when the user opens a PDF link for the first time.
	 * After patching, the `onPDFInternalsPatchSuccess` function (defined in src/patchers/pdf-internals.ts) will be called,
	 * in which `PDFViewerComponent.loadFile(file, subpath)` will be re-executed in order to refresh the PDF view and reflect the patch.
	 * However, `PDFViewerComponent` does not have the information of the subpath to be opened at the moment, so we need to store it here
	 * so that we can pass it to `loadFile` when the patch is successful.
	 * 
	 * Without this, when the user opens a link to PDF selection or annotation, it will not be highlighted (Obsidian-native highlight, not PDF++ highlight)
	 * properly if it is the first time the user opens a PDF link.
	 */
	subpathWhenPatched?: string;
	classes: {
		PDFView?: Constructor<PDFView>;
		PDFViewerComponent?: Constructor<PDFViewerComponent>;
		PDFViewerChild?: Constructor<PDFViewerChild>;
		PDFEmbed?: Constructor<PDFEmbed>;
	} = {};
	/** The pointer type ('mouse', 'touch' or 'pen') of the last pointerdown event in a PDF viewer, and when it happened. */
	lastPointerType: string | null = null;
	lastPointerDownTime = 0;
	/**
	 * The finger (or mouse button) that is down on a PDF viewer, if any: when it went down,
	 * and the text selection at that moment, i.e. before a long press changed it.
	 */
	press: { time: number, selection: Range | null } | null = null;
	/** Tracks the PDFViewerChild instance that an annotation popup was rendered on for the last time. */
	lastAnnotationPopupChild: PDFViewerChild | null = null;
	/** Maps a `div.pdf-container` element to the corresponding `PDFViewerChild` object. */
	// In most use cases of this map, the goal is also achieved by using lib.workspace.iteratePDFViewerChild.
	// However, **before PDF++ 0.40.18**, a PDF embed inside a Canvas text node cannot be handled by the function, so we needed this map.
	// As of 0.40.18, the function can handle it, but I will keep this map as it could be advantageous
	// in terms of performance (it can avoid iteration over all PDFViewerChild objects).
	// Also, there is a saying "if it ain't broke, don't fix it."
	pdfViewerChildren: Map<HTMLElement, PDFViewerChild> = new Map();
	/** Stores all the shown context menu objects. Used to close all visible menus programatically. */
	shownMenus: Set<Menu> = new Set();
	textDivFirstIdx: number;
	/** Whether the current version of Obsidian has the focus bug (see https://forum.obsidian.md/t/pdf-view-loses-focus-after-closing-command-palette-causing-some-commands-to-fail-to-run/97973). */
	obsidianHasFocusBug: boolean;
	/** Whether the current version of Obsidian has the text selection bug (see https://github.com/RyotaUshio/obsidian-pdf-plus/discussions/450). */
	obsidianHasTextSelectionBug: boolean;

	async onload() {
		this.checkVersion();


		await loadPdfJs();

		await this.loadSettings();
		await this.saveSettings();

		this.domManager = this.addChild(new DomManager(this));
		this.domManager.registerCalloutRenderer();


		this.patchObsidian();

		this.registerPDFEmbedCreator();

		this.registerHoverLinkSources();

		this.registerCommands();

		this.registerEvents();

		this.addSettingTab(this.settingTab = new PDFPlusSettingTab(this));
	}

	checkVersion() {
		// See:
		// https://forum.obsidian.md/t/in-1-8-0-pdf-copy-link-to-selection-fails-to-copy-proper-links-in-some-cases/93545
		// https://github.com/RyotaUshio/obsidian-pdf-plus/issues/327
		this.textDivFirstIdx = apiVersion === '1.8.0' ? 1 : 0;

		// See:
		// https://forum.obsidian.md/t/pdf-view-loses-focus-after-closing-command-palette-causing-some-commands-to-fail-to-run/97973
		this.obsidianHasFocusBug = !requireApiVersion('1.9.0');

		// See:
		// https://forum.obsidian.md/t/1-9-1-pdf-deep-links-to-some-text-selections-cannot-be-copied-text-selection-is-not-smooth/101227
		// https://github.com/RyotaUshio/obsidian-pdf-plus/discussions/450
		this.obsidianHasTextSelectionBug = requireApiVersion('1.9.0');

		InstallerVersionModal.openIfNecessary(this);
	}

	getDefaultSettings() {
		// Use structuredClone to ensure DEFAULT_SETTINGS and its properties are intact
		return structuredClone(DEFAULT_SETTINGS);
	}

	async loadSettings() {
		const data = await this.loadData();
		if (data && typeof data === 'object') {
			// Drop the options of features that have been removed
			for (const key of Object.keys(data)) {
				if (!isPDFPlusSettingsKey(key)) delete data[key];
			}
		}
		this.settings = Object.assign(this.getDefaultSettings(), data);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	loadLocalStorage(key: string) {
		return this.app.loadLocalStorage(this.manifest.id + '-' + key);
	}

	saveLocalStorage(key: string, value?: any) {
		this.app.saveLocalStorage(this.manifest.id + '-' + key, value);
	}

	private patchObsidian() {
		this.app.workspace.onLayoutReady(() => {
			patchWorkspace(this);
			patchPagePreview(this);
			patchMenu(this);
		});
		this.tryPatchUntilSuccess(patchPDFView);
		this.tryPatchUntilSuccess(patchPDFInternalFromPDFEmbed);
		this.tryPatchUntilSuccess(patchBacklink);
	}

	tryPatchUntilSuccess(patcher: (plugin: PDFPlus) => boolean, noticeOnFail?: () => Notice | undefined) {
		this.app.workspace.onLayoutReady(() => {
			const success = patcher(this);
			if (!success) {
				const notice = noticeOnFail?.();

				const eventRef = this.app.workspace.on('layout-change', () => {
					const success = patcher(this);
					if (success) {
						this.app.workspace.offref(eventRef);
						notice?.hide();
					}
				});
				this.registerEvent(eventRef);
			}
		});
	}

	private registerPDFEmbedCreator() {
		const originalPDFEmbedCreator = this.app.embedRegistry.embedByExtension['pdf'];

		this.register(() => {
			this.app.embedRegistry.unregisterExtension('pdf');
			this.app.embedRegistry.registerExtension('pdf', originalPDFEmbedCreator);
		});

		this.app.embedRegistry.unregisterExtension('pdf');
		this.app.embedRegistry.registerExtension('pdf', (ctx, file, subpath) => {
			const params = subpathToParams(subpath);

			// A region of a page (made by "Annotate region") is shown as an image of that region
			const region = this.getRegionFromParams(params);
			if (region) {
				const regionEmbed = new PDFRegionEmbed(ctx, file, region.page, region.rect);
				this.registerDomEvent(regionEmbed.containerEl, 'click', (evt) => {
					// Don't let the editor select the link when the image is clicked
					if (isTargetHTMLElement(evt, evt.target) && evt.target.closest('.cm-editor')) evt.preventDefault();
				});
				this.registerDomEvent(regionEmbed.containerEl, 'dblclick', (evt) => {
					this.app.workspace.openLinkText(file.path + subpath, '', Keymap.isModEvent(evt));
					evt.preventDefault();
				});
				return regionEmbed;
			}

			const embed = originalPDFEmbedCreator(ctx, file, subpath) as PDFEmbed;
			// @ts-ignore
			if (!this.classes.PDFEmbed) this.classes.PDFEmbed = embed.constructor;
			if (!this.patchStatus.pdfInternals) {
				patchPDFInternals(this, embed.viewer);
			}

			// Double-lick PDF embeds to open links
			this.registerDomEvent(embed.containerEl, 'dblclick', (evt) => {
				if (isTargetHTMLElement(evt, evt.target)
					// .pdf-container is necessary to avoid opening links when double-clicking on the toolbar
					&& evt.target.closest('.pdf-embed[src] > .pdf-container')) {
					const linktext = file.path + subpath;
					// we don't need sourcePath because linktext is the full path
					this.app.workspace.openLinkText(linktext, '', Keymap.isModEvent(evt));
					evt.preventDefault();
				}
			});

			if (params.has('color')) {
				embed.containerEl.dataset.highlightColor = params.get('color')!.toLowerCase();
			}
			return embed;
		});
	}

	/** The page and rectangle of `#page=3&rect=l,b,r,t`, or null if the subpath is not a valid region. */
	getRegionFromParams(params: URLSearchParams): { page: number, rect: Rect } | null {
		const page = Number(params.get('page'));
		const rect = (params.get('rect') ?? '').split(',').map(Number);
		if (!Number.isInteger(page) || page < 1 || rect.length !== 4 || rect.some((n) => !Number.isFinite(n))) return null;
		return { page, rect: rect as Rect };
	}

	private registerEvents() {
		// keep this.pdfViewerChildren up-to-date
		this.registerEvent(this.app.workspace.on('layout-change', () => {
			for (const pdfContainerEl of this.pdfViewerChildren.keys()) {
				if (!pdfContainerEl?.isShown()) this.pdfViewerChildren.delete(pdfContainerEl);
			}
		}));
	}

	/**
	 * Whether the current interaction in a PDF viewer comes from a touch screen (always on a phone or tablet).
	 * The pointerdown that started the gesture is trusted over `evt.pointerType`, because
	 * Chromium reports the contextmenu event fired by a touch long press as a mouse event.
	 */
	isTouchInteraction(evt?: MouseEvent) {
		if (Platform.isMobile) return true;
		if (this.lastPointerType && Date.now() - this.lastPointerDownTime < 10000) {
			return this.lastPointerType === 'touch';
		}
		if (evt && 'pointerType' in evt && typeof evt.pointerType === 'string') {
			return evt.pointerType === 'touch';
		}
		return false;
	}

	private registerHoverLinkSources() {
		this.registerHoverLinkSource('pdf-plus', {
			defaultMod: true,
			display: 'Annotator Plus: backlink highlights'
		});

		this.registerHoverLinkSource(PDFInternalLinkPostProcessor.HOVER_LINK_SOURCE_ID, {
			defaultMod: true,
			display: 'Annotator Plus: internal links in PDF'
		});

		this.registerHoverLinkSource(PDFOutlineItemPostProcessor.HOVER_LINK_SOURCE_ID, {
			defaultMod: true,
			display: 'Annotator Plus: outlines (bookmarks)'
		});

		this.registerHoverLinkSource(PDFThumbnailItemPostProcessor.HOVER_LINK_SOURCE_ID, {
			defaultMod: true,
			display: 'Annotator Plus: thumbnails'
		});
	}

	private registerCommands() {
		this.lib.commands.registerCommands();
	}

	on(evt: 'color-palette-state-change', callback: (data: { source: ColorPalette }) => any, context?: any): EventRef;
	on(evt: 'update-dom', callback: () => any, context?: any): EventRef;

	on(evt: string, callback: (...data: any) => any, context?: any): EventRef {
		return this.events.on(evt, callback, context);
	}

	off(evt: string, callback: (...data: any) => any) {
		this.events.off(evt, callback);
	}

	offref(ref: EventRef) {
		this.events.offref(ref);
	}

	trigger(evt: 'color-palette-state-change', data: { source: ColorPalette }): void;
	trigger(evt: 'update-dom'): void;

	trigger(evt: string, ...args: any[]): void {
		this.events.trigger(evt, ...args);
	}

	requireModKeyForLinkHover(id = 'pdf-plus') {
		// @ts-ignore
		return this.app.internalPlugins.plugins['page-preview']?.instance?.overrides?.[id]
			?? this.app.workspace.hoverLinkSources[id]?.defaultMod
			?? false;
	}

	/** The color selected in the color palette when a PDF is opened. */
	getDefaultAnnotationColor(): string | null {
		const names = Object.keys(COLORS);
		const wanted = this.settings.annotationDefaultColor.toLowerCase();
		return names.find((name) => name.toLowerCase() === wanted) ?? names[0] ?? null;
	}

	openSettingTab(): PDFPlusSettingTab {
		this.app.setting.open();
		// This `if` check is necessary. If we omit it, the following bug occurs:
		// https://github.com/RyotaUshio/obsidian-pdf-plus/issues/309
		// I learned this from the core Sync plugin's `openSettings` method.
		if (this.app.setting.activeTab !== this.settingTab) {
			this.app.setting.openTabById(this.manifest.id);
		}
		return this.settingTab;
	}

	openHotkeySettingTab(query?: string): SettingTab {
		this.app.setting.open();
		const tab = this.app.setting.openTabById('hotkeys');
		tab.setQuery(query ?? this.manifest.id);
		return tab;
	}

}
