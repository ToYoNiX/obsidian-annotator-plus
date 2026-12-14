import { Component, Modifier, Platform, CachedMetadata, ReferenceCache, parseLinktext, Menu } from 'obsidian';

import { ObsidianViewer, OldTextLayerBuilder, PDFPageView, Rect, TextContentItem, TextLayerBuilder } from 'typings';

export * from './color';
export * from './maps';
export * from './events';
export * from './typescript';


export function showMenuUnderParentEl(menu: Menu, parentEl: HTMLElement) {
    const { x, bottom, width } = parentEl.getBoundingClientRect();
    menu.setParentElement(parentEl)
        .showAtPosition({
            x,
            y: bottom,
            width,
            overlap: true,
            left: false
        });
    return menu;
}

// Thanks https://stackoverflow.com/a/54246501
export function camelCaseToKebabCase(camelCaseStr: string) {
    return camelCaseStr.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
}

/** Return an array of numbers from `from` (inclusive) to `to` (exclusive). */
export function range(from: number, to: number): number[] {
    return Array.from({ length: to - from }, (_, i) => from + i);
}

// Taken from app.js
export function getTextLayerNode(pageEl: HTMLElement, node: Node) {
    // Thanks to this line, we can detect if the selection spans across pages or not.
    if (!pageEl.contains(node)) return null;

    if (node.instanceOf(HTMLElement) && node.hasClass('textLayerNode')) return node;

    let n: Node | null = node;
    while (n = n.parentNode) {
        if (n === pageEl) return null;
        if (n.instanceOf(HTMLElement) && n.hasClass('textLayerNode'))
            return n;
    }

    return null;
}

// Taken from app.js.
// Takes care of the cases where the textLayerNode has multiple text nodes (I haven't experienced it though).
// => Maybe it takes search matches into account
export function getOffsetInTextLayerNode(textLayerNode: HTMLElement, node: Node, offsetInNode: number) {
    if (!textLayerNode.contains(node)) return null;

    const iterator = textLayerNode.doc.createNodeIterator(textLayerNode, NodeFilter.SHOW_TEXT);
    let textNode;
    let offset = offsetInNode;
    while ((textNode = iterator.nextNode()) && node !== textNode) { // Iterate over text nodes that come before `node`.
        offset += textNode.textContent!.length;
    }

    return offset;
}

/**
 * Get the position of the offset-th character in the given node.
 * The result is represented by a pair of the node and the offset within the node.
 * @param node The parent node
 * @param offset The offset within the parent node.
 */
export function getNodeAndOffsetOfTextPos(node: Node, offset: number) {
    const iter = node.doc.createNodeIterator(node, NodeFilter.SHOW_TEXT);
    let textNode;
    while ((textNode = iter.nextNode()) && offset >= textNode.textContent!.length) {
        offset -= textNode.textContent!.length;
    }
    return textNode ? { node: textNode as Text, offset } : null;
}

/** Generate the bounding box for each character in the given node. */
export function* getCharacterBoundingBoxes(node: Node) {
    const iter = node.doc.createNodeIterator(node, NodeFilter.SHOW_TEXT);
    let textNode;
    while (textNode = iter.nextNode()) {
        if (textNode.instanceOf(Text)) {
            for (let i = 0; i < textNode.length; i++) {
                const range = textNode.doc.createRange();
                range.setStart(textNode, i);
                range.setEnd(textNode, i + 1);
                const rect = range.getBoundingClientRect();
                const char = textNode.textContent![i];
                yield { char, rect };
            }
        }
    }
}

export function* toPDFCoords(pageView: PDFPageView, screenCoords: Iterable<{ x: number, y: number }>) {
    const pageEl = pageView.div;
    const style = pageEl.win.getComputedStyle(pageEl);
    const borderTop = parseFloat(style.borderTopWidth);
    const borderLeft = parseFloat(style.borderLeftWidth);
    const paddingTop = parseFloat(style.paddingTop);
    const paddingLeft = parseFloat(style.paddingLeft);
    const pageRect = pageEl.getBoundingClientRect();

    for (const { x, y } of screenCoords) {
        const xRelativeToPage = x - (pageRect.left + borderLeft + paddingLeft);
        const yRelativeToPage = y - (pageRect.top + borderTop + paddingTop);
        yield pageView.getPagePoint(xRelativeToPage, yRelativeToPage) as [number, number];
    }
}

export function* getCharactersWithBoundingBoxesInPDFCoords(pageView: PDFPageView, textLayerNode: HTMLElement) {
    for (const { char, rect } of getCharacterBoundingBoxes(textLayerNode)) {
        yield { char, rect: [...toPDFCoords(pageView, [{ x: rect.left, y: rect.bottom }, { x: rect.right, y: rect.top }])].flat() as Rect };
    }
}

/** Use this utility function whenever accessing textDivs or textContentItems in order to deal with different version of PDF.js bundled with Obsidian. */
export function getTextLayerInfo(textLayerBuilder: TextLayerBuilder | OldTextLayerBuilder): { textDivs: HTMLElement[], textContentItems: TextContentItem[] } | null {
    if ('textLayer' in textLayerBuilder) { // true if Obsidian is v1.8.0 or later
        return textLayerBuilder.textLayer;
    }
    return textLayerBuilder;
}

export const MODIFIERS: Modifier[] = ['Mod', 'Ctrl', 'Meta', 'Shift', 'Alt'];

export function isModifierName(name: string): name is Modifier {
    return (MODIFIERS as string[]).includes(name);
}

/** Check if the version `a` is newer than the version `b`. */
export function isVersionNewerThan(a: string, b: string) {
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }) === 1;
}

export function isVersionOlderThan(a: string, b: string) {
    return isVersionNewerThan(b, a);
}

export function getInstallerVersion(): string | null {
    return Platform.isDesktopApp ?
        // @ts-ignore
        window.electron.remote.app.getVersion() :
        null;
}

export function findReferenceCache(cache: CachedMetadata, start: number, end: number): ReferenceCache | undefined {
    return cache.links?.find((link) => start <= link.position.start.offset && link.position.end.offset <= end)
        ?? cache.embeds?.find((embed) => start <= embed.position.start.offset && embed.position.end.offset <= end);
}

export function getSubpathWithoutHash(linktext: string): string {
    let { subpath } = parseLinktext(linktext);
    if (subpath.startsWith('#')) subpath = subpath.slice(1);
    return subpath;
}

export function subpathToParams(subpath: string): URLSearchParams {
    if (subpath.startsWith('#')) subpath = subpath.slice(1);
    return new URLSearchParams(subpath);
}

export function paramsToSubpath(params: Record<string, any>) {
    return '#' + Object.entries(params)
        .filter(([k, v]) => k && (v || v === 0))
        .map(([k, v]) => `${k}=${v}`)
        .join('&');
}

export class MutationObservingChild extends Component {
    observer: MutationObserver;

    constructor(public targetEl: HTMLElement, public callback: MutationCallback, public options: MutationObserverInit) {
        super();
        this.observer = new MutationObserver(callback);
    }

    onload() {
        this.observer.observe(this.targetEl, this.options);
    }

    onunload() {
        this.observer.disconnect();
    }
}

/** EmbedLike includes embeds, canvas cards, Obsidian's native hover popovers, and Hover Editor. */
export function isNonEmbedLike(pdfViewer: ObsidianViewer): boolean {
    return !pdfViewer.isEmbed && !isHoverEditor(pdfViewer);
}

/** This is a PDF embed in a markdown file (not a hover popover or a canvas card). */
export function isEmbed(pdfViewer: ObsidianViewer): boolean {
    return pdfViewer.isEmbed && !isCanvas(pdfViewer) && !isHoverPopover(pdfViewer);
}

export function isCanvas(pdfViewer: ObsidianViewer): boolean {
    return !!(pdfViewer.dom?.containerEl.hasClass('canvas-node-content'));
}

export function isHoverPopover(pdfViewer: ObsidianViewer): boolean {
    return !!(pdfViewer.dom?.containerEl.closest('.hover-popover'));
}

export function isHoverEditor(pdfViewer: ObsidianViewer): boolean {
    // Hover Editor makes this.viewer.isEmbed false because it opens the file
    // as a stand alone PDF view.
    return !!(pdfViewer.dom?.containerEl.closest('.hover-editor'));
}

export function focusObsidian() {
    activeWindow.open('obsidian://');
}

export function getCJKRegexp(options?: Partial<{ japanese: boolean, korean: boolean }>) {
    options = { japanese: true, korean: true, ...options };
    let pattern = '';

    // CJK Unified Ideographs
    pattern += '\\u4e00-\\u9fff';
    // CJK Unified Ideographs Extension A
    pattern += '\\u3400-\\u4dbf';

    if (options.japanese) {
        // Hiragana
        pattern += '\\u3040-\\u309F';
        // Katakana
        pattern += '\\u30A0-\\u30FF';
        // Half-width Katakana
        pattern += '\\uFF65-\\uFF9F';
        // Katakana Phonetic Extensions
        pattern += '\\u31F0-\\u31FF';
        // Japanese Punctuation
        pattern += '\\u3000-\\u303F';
    }

    if (options.korean) {
        // Hangul Jamo
        pattern += '\\u1100-\\u11FF';
        // Hangul Jamo Extended-A
        pattern += '\\uA960-\\uA97F';
        // Hangul Jamo Extended-B
        pattern += '\\uD7B0-\\uD7FF';
        // Hangul Compatibility Jamo
        pattern += '\\u3130-\\u318F';
        // Hangul Syllables
        pattern += '\\uAC00-\\uD7AF';
    }

    const regexp = new RegExp(`[${pattern}]`);
    return regexp;
}

/** Process (possibly) multiline strings cleverly to convert it into a single line string. */
export function toSingleLine(str: string, removeWhitespaceBetweenCJChars = false): string {
    // Korean characters should be excluded because whitespace has a meaning in Korean.
    // https://github.com/RyotaUshio/obsidian-pdf-plus/issues/173
    const cjRegexp = getCJKRegexp({ korean: false });
    str = str.replace(/(.?)([\r\n]+)(.?)/g, (match, prev, br, next) => {
        if (cjRegexp.test(prev) && cjRegexp.test(next)) return prev + next;
        if (prev === '-' && next.match(/[a-zA-Z]/)) return next;
        // Replace the line break with a whitespace if the line break is followed by a non-empty character.
        return next ? prev + ' ' + next : prev;
    });
    if (removeWhitespaceBetweenCJChars) {
        str = str.replace(new RegExp(`(${cjRegexp.source}) (?=${cjRegexp.source})`, 'g'), '$1');
    }
    return window.pdfjsViewer.removeNullCharacters(window.pdfjsLib.normalizeUnicode(str));
}

/**
 * Encode a linktext for markdown links, i.e. `[display](linktext)`
 * Implementation borrowed from Obsidian's app.js
 */
export function encodeLinktext(linktext: string) {
    // eslint-disable-next-line no-control-regex
    return linktext.replace(/[\\\x00\x08\x0B\x0C\x0E-\x1F ]/g, (component) => encodeURIComponent(component));
}

export function repeat(func: () => any, n?: number) {
    n ??= 1;
    while (n--) func();
}

/**
 * Performs a depth-first traversal of the component tree rooted at the given component and calls the callback on each component.
 * @param component The component to start walking from.
 * @param callback Return `false` to stop walking the subtree rooted at the current component.
 */
export function walkDescendantComponents(component: Component, callback: (component: Component) => boolean | void) {
    const ret = callback(component);
    if (ret === false) return;
    for (const child of component._children) {
        walkDescendantComponents(child, callback);
    }
}

/**
 * Almost the same as `Component.prototype.load`, but if the component's `onload` method is async, 
 * this function waits for the promise to resolve.
 */
export async function loadComponentAsync(component: Component) {
    if (!component._loaded) {
        component._loaded = true;
        await component.onload();
        const promises = component._children.map(loadComponentAsync);
        await Promise.all(promises);
    }
}
