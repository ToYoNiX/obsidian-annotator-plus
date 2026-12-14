import { HoverParent, parseLinktext } from 'obsidian';
import { around } from 'monkey-around';

import PDFPlus from 'main';


export const patchPagePreview = (plugin: PDFPlus): boolean => {
    const app = plugin.app;
    const pagePreviewInstance = app.internalPlugins.plugins['page-preview'].instance;

    // Patch the instance instead of the prototype to avoid conflicts with Hover Editor
    // https://github.com/nothingislost/obsidian-hover-editor/issues/259

    plugin.register(around(pagePreviewInstance, {
        onLinkHover(old) {
            return function (hoverParent: HoverParent, targetEl: HTMLElement | null, linktext: string, sourcePath: string, state: any): void {
                const { path: linkpath, subpath } = parseLinktext(linktext);
                const file = app.metadataCache.getFirstLinkpathDest(linkpath, sourcePath);

                // Ignore the "height" parameter in hover previews of PDF links
                if (file?.extension === 'pdf' && sourcePath.endsWith('.md')) {
                    if (subpath.contains('height=')) {
                        const params = new URLSearchParams(subpath.slice(1));
                        linktext = linkpath
                            + '#'
                            + Array.from(params.entries())
                                .filter(([key]) => key !== 'height')
                                .map(([key, value]) => `${key}=${value}`)
                                .join('&');
                    }
                }

                old.call(this, hoverParent, targetEl, linktext, sourcePath, state);
            };
        }
    }));

    plugin.patchStatus.pagePreview = true;

    return true;
};
