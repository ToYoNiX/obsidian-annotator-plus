import { MarkdownRenderChild } from 'obsidian';

import PDFPlus from 'main';
import { ColorPalette } from 'color-palette';
import { BACKLINK_HOVER_COLOR, COLORS } from 'settings';
import { hexToRgb } from 'utils';
import { PDFPlusComponent } from 'lib/component';


/** Adds the CSS for the highlight colors and the [!PDF] callout. */
export class DomManager extends PDFPlusComponent {
	styleEl: HTMLStyleElement;

	constructor(plugin: PDFPlus) {
		super(plugin);
		this.styleEl = createEl('style', { attr: { id: 'pdf-plus-style' } });
		plugin.register(() => this.styleEl.remove());
		document.head.append(this.styleEl);
	}

	onload() {
		this.plugin.trigger('update-dom');
		this.styleEl.textContent = this.getCSS();
		this.app.workspace.trigger('css-change');
	}

	getCSS() {
		const css: string[] = [];

		for (const [name, color] of Object.entries(COLORS)) {
			const colorName = name.toLowerCase();
			css.push(
				`.pdf-plus-backlink-highlight-layer .pdf-plus-backlink:not(.hovered-highlight)[data-highlight-color="${colorName}"],`,
				`.pdf-embed[data-highlight-color="${colorName}"] .textLayer .mod-focused {`,
				`    --pdf-plus-color: ${color};`,
				`    --pdf-plus-backlink-icon-color: ${color};`,
				`    --pdf-plus-rect-color: ${color};`,
				`}`,
				`.${ColorPalette.CLS}-item[data-highlight-color="${colorName}"] > .${ColorPalette.CLS}-item-inner {`,
				`    background-color: ${color};`,
				`}`,
			);
		}

		const defaultColor = 'rgb(var(--text-highlight-bg-rgb))';
		css.push(
			`.pdf-plus-backlink-highlight-layer .pdf-plus-backlink:not(.hovered-highlight) {`,
			`    --pdf-plus-color: ${defaultColor};`,
			`    --pdf-plus-backlink-icon-color: ${defaultColor};`,
			`    --pdf-plus-rect-color: ${defaultColor};`,
			`}`,
			`.pdf-plus-backlink-highlight-layer .pdf-plus-backlink.hovered-highlight {`,
			`    --pdf-plus-color: ${BACKLINK_HOVER_COLOR};`,
			`    --pdf-plus-backlink-icon-color: ${BACKLINK_HOVER_COLOR};`,
			`    --pdf-plus-rect-color: ${BACKLINK_HOVER_COLOR};`,
			`}`,
		);

		// CSS variables holding each color as "R, G, B"
		css.push(`body {`, `    --pdf-plus-default-color-rgb: var(--text-highlight-bg-rgb);`);
		for (const [name, hex] of Object.entries(COLORS)) {
			const varName = this.toCSSVariableName(name);
			const rgb = hexToRgb(hex);
			if (varName && rgb) css.push(`    ${varName}: ${rgb.r}, ${rgb.g}, ${rgb.b};`);
		}
		css.push(`}`);

		// [!PDF|color] callouts
		for (const name of Object.keys(COLORS)) {
			const varName = this.toCSSVariableName(name) ?? '--pdf-plus-default-color-rgb';
			css.push(
				`.callout[data-callout="pdf"][data-callout-metadata="${name.toLowerCase()}"] {`,
				`    --callout-color: var(${varName});`,
				`    background-color: rgba(var(--callout-color), var(--pdf-plus-highlight-opacity, 0.2));`,
				`}`,
			);
		}
		css.push(
			`.callout[data-callout="pdf"] {`,
			`    --callout-color: var(--pdf-plus-default-color-rgb);`,
			`    --callout-icon: lucide-highlighter;`,
			`    background-color: rgba(var(--callout-color), var(--pdf-plus-highlight-opacity, 0.2));`,
			`}`,
		);

		return css.join('\n');
	}

	/** Lets a callout like [!PDF|255,0,0] use an RGB color. */
	registerCalloutRenderer() {
		this.plugin.registerMarkdownPostProcessor((el, ctx) => {
			for (const calloutEl of el.querySelectorAll<HTMLElement>('.callout[data-callout="pdf"][data-callout-metadata*=","]')) {
				ctx.addChild(new PDFPlusCalloutRenderer(calloutEl));
			}
		});
	}

	toCSSVariableName(colorName: string): string | null {
		// extract alphanumeric parts from colorName, and then concatenate them with '-'
		let encoded = colorName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
		// strip leading and trailing '-'
		encoded = encoded.replace(/^-+|-+$/g, '');
		return encoded ? '--pdf-plus-' + encoded + '-rgb' : null;
	}
}

class PDFPlusCalloutRenderer extends MarkdownRenderChild {
	onload() {
		const metadata = this.containerEl.dataset.calloutMetadata;
		if (metadata) {
			const rgb = metadata.split(',').map((val) => parseInt(val));
			const isRgb = rgb.length === 3 && rgb.every((val) => 0 <= val && val <= 255);

			if (isRgb) {
				this.containerEl.style.setProperty('--callout-color', rgb.join(', '));
			}
		}
	}
}
