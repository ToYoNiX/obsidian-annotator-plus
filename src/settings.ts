import { HexString, Modifier, PluginSettingTab, Setting } from 'obsidian';

import PDFPlus from 'main';
import { ExtendedPaneType } from 'lib/workspace-lib';
import { AutoFocusTarget } from 'lib/copy-link';
import { PageLabelUpdateMethod } from 'modals';
import { ScrollMode, SidebarView, SpreadMode } from 'pdfjs-enums';
import { normalizeHeadingSetting } from 'utils/insert-under-heading';


export type SelectionBacklinkVisualizeStyle = 'highlight' | 'underline';
type HoverHighlightAction = 'open' | 'preview';
type NewFileLocation = 'root' | 'current' | 'folder';
export type ImageExtension = 'png' | 'jpg' | 'webp' | 'bmp';
type ActionOnCitationHover = 'none' | 'pdf-plus-bib-popover' | 'google-scholar-popover';
type MobileCopyAction = 'text' | 'obsidian' | 'pdf-plus';

export interface NamedTemplate {
	name: string;
	template: string;
}

export const DEFAULT_BACKLINK_HOVER_COLOR = 'green';

export interface PDFPlusSettings {
	displayTextFormats: NamedTemplate[];
	defaultDisplayTextFormatIndex: number,
	syncDisplayTextFormat: boolean;
	syncDefaultDisplayTextFormat: boolean;
	copyCommands: NamedTemplate[];
	useAnotherCopyTemplateWhenNoSelection: boolean;
	copyTemplateWhenNoSelection: string;
	trimSelectionEmbed: boolean;
	embedMargin: number;
	noSidebarInEmbed: boolean;
	noSpreadModeInEmbed: boolean;
	embedUnscrollable: boolean;
	singleTabForSinglePDF: boolean;
	highlightExistingTab: boolean;
	existingTabHighlightOpacity: number;
	existingTabHighlightDuration: number;
	paneTypeForFirstPDFLeaf: ExtendedPaneType;
	openLinkNextToExistingPDFTab: boolean;
	openPDFWithDefaultApp: boolean;
	openPDFWithDefaultAppAndObsidian: boolean;
	focusObsidianAfterOpenPDFWithDefaultApp: boolean;
	syncWithDefaultApp: boolean;
	dontActivateAfterOpenPDF: boolean;
	dontActivateAfterOpenMD: boolean;
	highlightDuration: number;
	noTextHighlightsInEmbed: boolean;
	noAnnotationHighlightsInEmbed: boolean;
	persistentTextHighlightsInEmbed: boolean;
	persistentAnnotationHighlightsInEmbed: boolean;
	highlightBacklinks: boolean;
	selectionBacklinkVisualizeStyle: SelectionBacklinkVisualizeStyle;
	dblclickEmbedToOpenLink: boolean;
	highlightBacklinksPane: boolean;
	highlightOnHoverBacklinkPane: boolean;
	backlinkHoverColor: HexString;
	colors: Record<string, HexString>;
	defaultColor: string;
	defaultColorPaletteItemIndex: number;
	syncColorPaletteItem: boolean;
	syncDefaultColorPaletteItem: boolean;
	colorPaletteInToolbar: boolean;
	noColorButtonInColorPalette: boolean;
	colorPaletteInEmbedToolbar: boolean;
	quietColorPaletteTooltip: boolean;
	showStatusInToolbar: boolean;
	highlightColorSpecifiedOnly: boolean;
	doubleClickHighlightToOpenBacklink: boolean;
	hoverHighlightAction: HoverHighlightAction;
	paneTypeForFirstMDLeaf: ExtendedPaneType;
	singleMDLeafInSidebar: boolean;
	alwaysUseSidebar: boolean;
	ignoreExistingMarkdownTabIn: ('leftSplit' | 'rightSplit' | 'floatingSplit')[];
	defaultColorPaletteActionIndex: number,
	syncColorPaletteAction: boolean;
	syncDefaultColorPaletteAction: boolean;
	proxyMDProperty: string;
	hoverPDFLinkToOpen: boolean;
	ignoreHeightParamInPopoverPreview: boolean;
	filterBacklinksByPageDefault: boolean;
	showBacklinkToPage: boolean;
	enableHoverPDFInternalLink: boolean;
	recordPDFInternalLinkHistory: boolean;
	alwaysRecordHistory: boolean;
	renderMarkdownInStickyNote: boolean;
	enablePDFEdit: boolean;
	author: string;
	writeHighlightToFileOpacity: number;
	defaultWriteFileToggle: boolean;
	syncWriteFileToggle: boolean;
	syncDefaultWriteFileToggle: boolean;
	enableAnnotationContentEdit: boolean;
	warnEveryAnnotationDelete: boolean;
	warnBacklinkedAnnotationDelete: boolean;
	enableAnnotationDeletion: boolean;
	enableEditEncryptedPDF: boolean;
	pdfLinkColor: HexString;
	pdfLinkBorder: boolean;
	replaceContextMenu: boolean;
	showContextMenuOnMouseUpIf: 'always' | 'never' | Modifier;
	contextMenuConfig: { id: string, visible: boolean }[];
	selectionProductMenuConfig: ('color' | 'copy-format' | 'display')[];
	writeFileProductMenuConfig: ('color' | 'copy-format' | 'display')[];
	annotationProductMenuConfig: ('copy-format' | 'display')[];
	updateColorPaletteStateFromContextMenu: boolean;
	showContextMenuOnTablet: boolean;
	mobileCopyAction: MobileCopyAction;
	executeBuiltinCommandForOutline: boolean;
	executeBuiltinCommandForZoom: boolean;
	executeFontSizeAdjusterCommand: boolean;
	closeSidebarWithShowCommandIfExist: boolean;
	autoHidePDFSidebar: boolean;
	defaultSidebarView: SidebarView;
	outlineDrag: boolean;
	outlineContextMenu: boolean;
	outlineLinkDisplayTextFormat: string;
	outlineLinkCopyFormat: string;
	recordHistoryOnOutlineClick: boolean;
	popoverPreviewOnOutlineHover: boolean;
	thumbnailDrag: boolean;
	thumbnailContextMenu: boolean;
	thumbnailLinkDisplayTextFormat: string;
	thumbnailLinkCopyFormat: string;
	recordHistoryOnThumbnailClick: boolean;
	popoverPreviewOnThumbnailHover: boolean;
	annotationPopupDrag: boolean;
	showAnnotationPopupOnHover: boolean;
	useCallout: boolean;
	calloutType: string;
	calloutIcon: string;
	// canvasContextMenu: boolean;
	highlightBacklinksInEmbed: boolean;
	highlightBacklinksInHoverPopover: boolean;
	highlightBacklinksInCanvas: boolean;
	clickPDFInternalLinkWithModifierKey: boolean;
	clickOutlineItemWithModifierKey: boolean;
	clickThumbnailWithModifierKey: boolean;
	focusEditorAfterAutoPaste: boolean;
	clearSelectionAfterAutoPaste: boolean;
	respectCursorPositionWhenAutoPaste: boolean;
	blankLineAboveAppendedContent: boolean;
	autoCopy: boolean;
	autoFocus: boolean;
	autoPaste: boolean;
	autoFocusTarget: AutoFocusTarget;
	autoPasteTarget: AutoFocusTarget;
	openAutoFocusTargetIfNotOpened: boolean;
	howToOpenAutoFocusTargetIfNotOpened: ExtendedPaneType | 'hover-editor';
	closeHoverEditorWhenLostFocus: boolean;
	closeSidebarWhenLostFocus: boolean;
	openAutoFocusTargetInEditingView: boolean;
	executeCommandWhenTargetNotIdentified: boolean;
	commandToExecuteWhenTargetNotIdentified: string;
	autoPasteTargetDialogTimeoutSec: number;
	autoCopyToggleRibbonIcon: boolean;
	autoCopyIconName: string;
	autoFocusToggleRibbonIcon: boolean;
	autoFocusIconName: string;
	autoPasteToggleRibbonIcon: boolean;
	autoPasteIconName: string;
	viewSyncFollowPageNumber: boolean;
	viewSyncPageDebounceInterval: number;
	openAfterExtractPages: boolean;
	howToOpenExtractedPDF: ExtendedPaneType;
	warnEveryPageDelete: boolean;
	warnBacklinkedPageDelete: boolean;
	extractPageInPlace: boolean;
	askExtractPageInPlace: boolean;
	pageLabelUpdateWhenInsertPage: PageLabelUpdateMethod;
	pageLabelUpdateWhenDeletePage: PageLabelUpdateMethod;
	pageLabelUpdateWhenExtractPage: PageLabelUpdateMethod;
	askPageLabelUpdateWhenInsertPage: boolean;
	askPageLabelUpdateWhenDeletePage: boolean;
	askPageLabelUpdateWhenExtractPage: boolean;
	copyOutlineAsListFormat: string;
	copyOutlineAsListDisplayTextFormat: string;
	copyOutlineAsHeadingsFormat: string;
	copyOutlineAsHeadingsDisplayTextFormat: string;
	copyOutlineAsHeadingsMinLevel: number;
	newFileNameFormat: string;
	newFileTemplatePath: string;
	newPDFLocation: NewFileLocation;
	newPDFFolderPath: string;
	rectEmbedStaticImage: boolean;
	rectImageFormat: 'file' | 'data-url';
	rectImageExtension: ImageExtension;
	rectEmbedResolution: number;
	zoomToFitRect: boolean;
	rectFollowAdaptToTheme: boolean;
	includeColorWhenCopyingRectLink: boolean;
	backlinkIconSize: number;
	showBacklinkIconForSelection: boolean;
	showBacklinkIconForAnnotation: boolean;
	showBacklinkIconForOffset: boolean;
	showBacklinkIconForRect: boolean;
	showBoundingRectForBacklinkedAnnot: boolean;
	hideReplyAnnotation: boolean;
	hideStampAnnotation: boolean;
	searchLinkHighlightAll: 'true' | 'false' | 'default';
	searchLinkCaseSensitive: 'true' | 'false' | 'default';
	searchLinkMatchDiacritics: 'true' | 'false' | 'default';
	searchLinkEntireWord: 'true' | 'false' | 'default';
	dontFitWidthWhenOpenPDFLink: boolean;
	preserveCurrentLeftOffsetWhenOpenPDFLink: boolean;
	defaultZoomValue: string; // 'page-width' | 'page-height' | 'page-fit' | '<PERCENTAGE>'
	scrollModeOnLoad: ScrollMode;
	spreadModeOnLoad: SpreadMode;
	usePageUpAndPageDown: boolean;
	hoverableDropdownMenuInToolbar: boolean;
	zoomLevelInputBoxInToolbar: boolean;
	popoverPreviewOnExternalLinkHover: boolean;
	actionOnCitationHover: ActionOnCitationHover;
	anystylePath: string;
	enableBibInEmbed: boolean;
	enableBibInHoverPopover: boolean;
	enableBibInCanvas: boolean;
	citationIdPatterns: string;
	copyAsSingleLine: boolean;
	removeWhitespaceBetweenCJChars: boolean;
	// Follows the same format as Obsidian's "Default location for new attachments
	// (`attachmentFolderPath`)" option, except for an empty string meaning 
	// following the Obsidian default
	dummyFileFolderPath: string;
	externalURIPatterns: string[];
	modifierToDropExternalPDFToCreateDummy: Modifier[];
	vim: boolean;
	vimrcPath: string;
	vimVisualMotion: boolean;
	vimScrollSize: number;
	vimLargerScrollSizeWhenZoomIn: boolean;
	vimContinuousScrollSpeed: number;
	vimSmoothScroll: boolean;
	vimHlsearch: boolean;
	vimIncsearch: boolean;
	enableVimInContextMenu: boolean;
	enableVimOutlineMode: boolean;
	vimSmoothOutlineMode: boolean;
	vimHintChars: string;
	vimHintArgs: string;
	PATH: string;
	autoCheckForUpdates: boolean;
	fixObsidianTextSelectionBug: boolean;
	// Annotator Plus
	/** The block added to the linked notes for each annotation. Same variables as the copy templates. */
	annotationTemplate: string;
	/** The heading (with its level) that annotations are added under. */
	annotationHeading: string;
	/** The name of the color selected in the color palette when a PDF is opened. */
	annotationDefaultColor: string;
	/** The frontmatter properties that link a note to its PDF (comma-separated). */
	annotationProperties: string;
	/** Not shown in the settings: notes with these tags never receive annotations. */
	annotationExcludeTags: string;
}

export const DEFAULT_SETTINGS: PDFPlusSettings = {
	displayTextFormats: [
		// {
		// 	name: 'Obsidian default',
		// 	template: '{{file.basename}}, page {{page}}',
		// },
		{
			name: 'Title & page',
			template: '{{file.basename}}, p.{{pageLabel}}',
		},
		{
			name: 'Page',
			template: 'p.{{pageLabel}}',
		},
		{
			name: 'Text',
			template: '{{text}}',
		},
		{
			name: 'Emoji',
			template: '📖'
		},
		{
			name: 'None',
			template: ''
		}
	],
	defaultDisplayTextFormatIndex: 0,
	syncDisplayTextFormat: true,
	syncDefaultDisplayTextFormat: false,
	copyCommands: [
		{
			name: 'Quote',
			template: '> ({{linkWithDisplay}})\n> {{text}}\n',
		},
		{
			name: 'Link',
			template: '{{linkWithDisplay}}'
		},
		{
			name: 'Embed',
			template: '!{{link}}',
		},
		{
			name: 'Callout',
			template: '> [!{{calloutType}}|{{color}}] {{linkWithDisplay}}\n> {{text}}\n',
		},
		{
			name: 'Quote in callout',
			template: '> [!{{calloutType}}|{{color}}] {{linkWithDisplay}}\n> > {{text}}\n> \n> ',
		}
	],
	useAnotherCopyTemplateWhenNoSelection: false,
	copyTemplateWhenNoSelection: '{{linkToPageWithDisplay}}',
	trimSelectionEmbed: false,
	embedMargin: 50,
	noSidebarInEmbed: true,
	noSpreadModeInEmbed: true,
	embedUnscrollable: false,
	singleTabForSinglePDF: true,
	highlightExistingTab: false,
	existingTabHighlightOpacity: 0.5,
	existingTabHighlightDuration: 0.75,
	paneTypeForFirstPDFLeaf: '',
	openLinkNextToExistingPDFTab: false,
	openPDFWithDefaultApp: false,
	openPDFWithDefaultAppAndObsidian: true,
	focusObsidianAfterOpenPDFWithDefaultApp: true,
	syncWithDefaultApp: false,
	dontActivateAfterOpenPDF: true,
	dontActivateAfterOpenMD: true,
	highlightDuration: 0.75,
	noTextHighlightsInEmbed: false,
	noAnnotationHighlightsInEmbed: true,
	persistentTextHighlightsInEmbed: true,
	persistentAnnotationHighlightsInEmbed: false,
	highlightBacklinks: true,
	selectionBacklinkVisualizeStyle: 'highlight',
	dblclickEmbedToOpenLink: true,
	highlightBacklinksPane: true,
	highlightOnHoverBacklinkPane: true,
	backlinkHoverColor: '',
	colors: {
		'Yellow': '#ffd000',
		'Red': '#ea5252',
		'Note': '#086ddd',
		'Important': '#bb61e5',
	},
	defaultColor: '',
	defaultColorPaletteItemIndex: 0,
	syncColorPaletteItem: true,
	syncDefaultColorPaletteItem: false,
	colorPaletteInToolbar: true,
	noColorButtonInColorPalette: true,
	colorPaletteInEmbedToolbar: false,
	quietColorPaletteTooltip: false,
	showStatusInToolbar: true,
	highlightColorSpecifiedOnly: false,
	doubleClickHighlightToOpenBacklink: true,
	hoverHighlightAction: 'preview',
	paneTypeForFirstMDLeaf: 'right',
	singleMDLeafInSidebar: true,
	alwaysUseSidebar: true,
	ignoreExistingMarkdownTabIn: [],
	defaultColorPaletteActionIndex: 4,
	syncColorPaletteAction: true,
	syncDefaultColorPaletteAction: false,
	proxyMDProperty: 'PDF',
	hoverPDFLinkToOpen: false,
	ignoreHeightParamInPopoverPreview: true,
	filterBacklinksByPageDefault: true,
	showBacklinkToPage: true,
	enableHoverPDFInternalLink: true,
	recordPDFInternalLinkHistory: true,
	alwaysRecordHistory: true,
	renderMarkdownInStickyNote: false,
	enablePDFEdit: false,
	author: '',
	writeHighlightToFileOpacity: 0.2,
	defaultWriteFileToggle: false,
	syncWriteFileToggle: true,
	syncDefaultWriteFileToggle: false,
	enableAnnotationDeletion: true,
	warnEveryAnnotationDelete: false,
	warnBacklinkedAnnotationDelete: true,
	enableAnnotationContentEdit: true,
	enableEditEncryptedPDF: false,
	pdfLinkColor: '#04a802',
	pdfLinkBorder: false,
	replaceContextMenu: true,
	showContextMenuOnMouseUpIf: 'Mod',
	contextMenuConfig: [
		{ id: 'annotate', visible: true },
		{ id: 'action', visible: true },
		{ id: 'selection', visible: true },
		{ id: 'write-file', visible: true },
		{ id: 'annotation', visible: true },
		{ id: 'modify-annotation', visible: true },
		{ id: 'link', visible: true },
		{ id: 'text', visible: true },
		{ id: 'search', visible: true },
		{ id: 'speech', visible: true },
		{ id: 'page', visible: true },
		{ id: 'settings', visible: true },
	],
	selectionProductMenuConfig: ['color', 'copy-format', 'display'],
	writeFileProductMenuConfig: ['color', 'copy-format', 'display'],
	annotationProductMenuConfig: ['copy-format', 'display'],
	updateColorPaletteStateFromContextMenu: true,
	mobileCopyAction: 'pdf-plus',
	showContextMenuOnTablet: false,
	executeBuiltinCommandForOutline: true,
	executeBuiltinCommandForZoom: true,
	executeFontSizeAdjusterCommand: true,
	closeSidebarWithShowCommandIfExist: true,
	autoHidePDFSidebar: false,
	defaultSidebarView: SidebarView.THUMBS,
	outlineDrag: true,
	outlineContextMenu: true,
	outlineLinkDisplayTextFormat: '{{file.basename}}, {{text}}',
	outlineLinkCopyFormat: '{{linkWithDisplay}}',
	recordHistoryOnOutlineClick: true,
	popoverPreviewOnOutlineHover: true,
	thumbnailDrag: true,
	thumbnailContextMenu: true,
	thumbnailLinkDisplayTextFormat: '{{file.basename}}, p.{{pageLabel}}',
	thumbnailLinkCopyFormat: '{{linkWithDisplay}}',
	recordHistoryOnThumbnailClick: true,
	popoverPreviewOnThumbnailHover: true,
	annotationPopupDrag: true,
	showAnnotationPopupOnHover: true,
	useCallout: true,
	calloutType: 'PDF',
	calloutIcon: 'highlighter',
	// canvasContextMenu: true
	highlightBacklinksInEmbed: false,
	highlightBacklinksInHoverPopover: false,
	highlightBacklinksInCanvas: true,
	clickPDFInternalLinkWithModifierKey: true,
	clickOutlineItemWithModifierKey: true,
	clickThumbnailWithModifierKey: true,
	focusEditorAfterAutoPaste: true,
	clearSelectionAfterAutoPaste: true,
	respectCursorPositionWhenAutoPaste: true,
	blankLineAboveAppendedContent: true,
	autoCopy: false,
	autoFocus: false,
	autoPaste: false,
	autoFocusTarget: 'last-active-and-open-then-last-paste',
	autoPasteTarget: 'last-active-and-open-then-last-paste',
	openAutoFocusTargetIfNotOpened: true,
	howToOpenAutoFocusTargetIfNotOpened: 'right',
	closeHoverEditorWhenLostFocus: true,
	closeSidebarWhenLostFocus: false,
	openAutoFocusTargetInEditingView: true,
	executeCommandWhenTargetNotIdentified: true,
	commandToExecuteWhenTargetNotIdentified: 'switcher:open',
	autoPasteTargetDialogTimeoutSec: 20,
	autoCopyToggleRibbonIcon: true,
	autoCopyIconName: 'highlighter',
	autoFocusToggleRibbonIcon: true,
	autoFocusIconName: 'zap',
	autoPasteToggleRibbonIcon: true,
	autoPasteIconName: 'clipboard-paste',
	viewSyncFollowPageNumber: true,
	viewSyncPageDebounceInterval: 0.3,
	openAfterExtractPages: true,
	howToOpenExtractedPDF: 'tab',
	warnEveryPageDelete: false,
	warnBacklinkedPageDelete: true,
	extractPageInPlace: false,
	askExtractPageInPlace: true,
	pageLabelUpdateWhenInsertPage: 'keep',
	pageLabelUpdateWhenDeletePage: 'keep',
	pageLabelUpdateWhenExtractPage: 'keep',
	askPageLabelUpdateWhenInsertPage: true,
	askPageLabelUpdateWhenDeletePage: true,
	askPageLabelUpdateWhenExtractPage: true,
	copyOutlineAsListFormat: '{{linkWithDisplay}}',
	copyOutlineAsListDisplayTextFormat: '{{text}}',
	copyOutlineAsHeadingsFormat: '{{text}}\n\n{{linkWithDisplay}}',
	copyOutlineAsHeadingsDisplayTextFormat: 'p.{{pageLabel}}',
	copyOutlineAsHeadingsMinLevel: 2,
	newFileNameFormat: '',
	newFileTemplatePath: '',
	newPDFLocation: 'current',
	newPDFFolderPath: '',
	rectEmbedStaticImage: false,
	rectImageFormat: 'file',
	rectImageExtension: 'webp',
	zoomToFitRect: false,
	rectFollowAdaptToTheme: true,
	rectEmbedResolution: 100,
	includeColorWhenCopyingRectLink: true,
	backlinkIconSize: 50,
	showBacklinkIconForSelection: false,
	showBacklinkIconForAnnotation: false,
	showBacklinkIconForOffset: true,
	showBacklinkIconForRect: false,
	showBoundingRectForBacklinkedAnnot: false,
	hideReplyAnnotation: false,
	hideStampAnnotation: false,
	searchLinkHighlightAll: 'true',
	searchLinkCaseSensitive: 'true',
	searchLinkMatchDiacritics: 'default',
	searchLinkEntireWord: 'false',
	dontFitWidthWhenOpenPDFLink: true,
	preserveCurrentLeftOffsetWhenOpenPDFLink: false,
	defaultZoomValue: 'page-width',
	scrollModeOnLoad: ScrollMode.VERTICAL,
	spreadModeOnLoad: SpreadMode.NONE,
	usePageUpAndPageDown: true,
	hoverableDropdownMenuInToolbar: true,
	zoomLevelInputBoxInToolbar: true,
	popoverPreviewOnExternalLinkHover: true,
	actionOnCitationHover: 'pdf-plus-bib-popover',
	anystylePath: '',
	enableBibInEmbed: false,
	enableBibInHoverPopover: false,
	enableBibInCanvas: true,
	citationIdPatterns: '^cite.\n^bib\\d+$',
	copyAsSingleLine: true,
	removeWhitespaceBetweenCJChars: true,
	dummyFileFolderPath: '',
	externalURIPatterns: [
		'.*\\.pdf$',
		'https://arxiv.org/pdf/.*'
	],
	modifierToDropExternalPDFToCreateDummy: ['Shift'],
	vim: false,
	vimrcPath: '',
	vimVisualMotion: true,
	vimScrollSize: 40,
	vimLargerScrollSizeWhenZoomIn: true,
	vimContinuousScrollSpeed: 1.2,
	vimSmoothScroll: true,
	vimHlsearch: true,
	vimIncsearch: true,
	enableVimInContextMenu: true,
	enableVimOutlineMode: true,
	vimSmoothOutlineMode: true,
	vimHintChars: 'hjklasdfgyuiopqwertnmzxcvb',
	vimHintArgs: 'all',
	PATH: '',
	autoCheckForUpdates: false,
	fixObsidianTextSelectionBug: true,
	annotationTemplate: '> [!PDF|{{color}}] {{linkWithDisplay}}\n> {{text}}\n',
	annotationHeading: '## Annotations',
	annotationDefaultColor: 'Yellow',
	annotationProperties: 'up',
	annotationExcludeTags: '',
};


export function isPDFPlusSettingsKey(key: string): key is keyof PDFPlusSettings {
	return DEFAULT_SETTINGS.hasOwnProperty(key);
}


/**
 * Annotator Plus keeps just four settings. Everything else PDF++ offered stays at its default value.
 */
export class PDFPlusSettingTab extends PluginSettingTab {
	constructor(public plugin: PDFPlus) {
		super(plugin.app, plugin);
		this.containerEl.addClass('pdf-plus-settings');
	}

	display() {
		const { containerEl, plugin } = this;
		const settings = plugin.settings;
		containerEl.empty();

		new Setting(containerEl)
			.setName('Property')
			.setDesc('A note gets the annotations of every PDF it links in this property, either one link or a list. Separate several property names with commas.')
			.addText((text) => {
				text.setValue(settings.annotationProperties)
					.setPlaceholder(DEFAULT_SETTINGS.annotationProperties)
					.onChange(async (value) => {
						settings.annotationProperties = value;
						await plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName('Annotation template')
			.setDesc(createFragment((el) => {
				el.appendText('The block added to the note for each annotation. Variables: ');
				for (const [i, variable] of ['{{linkWithDisplay}}', '{{link}}', '{{text}}', '{{color}}', '{{page}}', '{{pageLabel}}'].entries()) {
					if (i) el.appendText(', ');
					el.createEl('code', { text: variable });
				}
				el.appendText('.');
			}))
			.addTextArea((textarea) => {
				textarea.inputEl.rows = 4;
				textarea.inputEl.addClass('annotator-plus-template-input');
				textarea.setValue(settings.annotationTemplate)
					.setPlaceholder(DEFAULT_SETTINGS.annotationTemplate)
					.onChange(async (value) => {
						settings.annotationTemplate = value;
						await plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName('Heading')
			.setDesc('Annotations go at the end of this section. It is created at the end of the note if it is missing.')
			.addText((text) => {
				text.setValue(settings.annotationHeading)
					.setPlaceholder(DEFAULT_SETTINGS.annotationHeading)
					.onChange(async (value) => {
						settings.annotationHeading = value;
						await plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName('Default color')
			.setDesc('The color selected in the toolbar when you open a PDF.')
			.addDropdown((dropdown) => {
				for (const name of Object.keys(settings.colors)) {
					dropdown.addOption(name, name);
				}
				dropdown.setValue(plugin.getDefaultAnnotationColor() ?? '')
					.onChange(async (value) => {
						settings.annotationDefaultColor = value;
						await plugin.saveSettings();
					});
			});
	}

	async hide() {
		const settings = this.plugin.settings;
		if (!settings.annotationTemplate.trim()) settings.annotationTemplate = DEFAULT_SETTINGS.annotationTemplate;
		if (!this.plugin.lib.annotate.getPropertyNames().length) settings.annotationProperties = DEFAULT_SETTINGS.annotationProperties;
		// "Annotations" is read as "## Annotations"
		settings.annotationHeading = settings.annotationHeading.replace(/^[#\s]*/, '').trim()
			? normalizeHeadingSetting(settings.annotationHeading)
			: DEFAULT_SETTINGS.annotationHeading;
		await this.plugin.saveSettings();
		this.containerEl.empty();
	}
}
