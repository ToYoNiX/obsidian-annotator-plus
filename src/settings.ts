import { HexString, PluginSettingTab, Setting } from 'obsidian';

import PDFPlus from 'main';
import { normalizeHeadingSetting } from 'utils/insert-under-heading';


/** The highlight colors shown in the toolbar. */
export const COLORS: Record<string, HexString> = {
	'Yellow': '#ffd000',
	'Red': '#ea5252',
	'Note': '#086ddd',
	'Important': '#bb61e5',
};

/** The display text of the links in an annotation, e.g. "Book, p.12". */
export const DISPLAY_TEXT_FORMAT = '{{file.basename}}, p.{{pageLabel}}';

/** The color of a highlight while its link is hovered in the backlinks pane. */
export const BACKLINK_HOVER_COLOR = 'green';

export interface PDFPlusSettings {
	annotationTemplate: string;
	annotationHeading: string;
	annotationDefaultColor: string;
	annotationProperties: string;
	annotationExcludeTags: string;
}

export const DEFAULT_SETTINGS: PDFPlusSettings = {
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
 * Annotator Plus has four settings in this tab (plus the hidden `annotationExcludeTags`). Everything else is fixed in code.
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
				for (const name of Object.keys(COLORS)) {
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
