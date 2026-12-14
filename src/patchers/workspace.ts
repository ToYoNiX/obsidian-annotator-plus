import { OpenViewState, PaneType, Workspace, parseLinktext } from 'obsidian';
import { around } from 'monkey-around';

import PDFPlus from 'main';


/** Opens a link to a PDF in the tab that already shows that PDF, if there is one. */
export const patchWorkspace = (plugin: PDFPlus) => {
    const app = plugin.app;
    const lib = plugin.lib;

    plugin.register(around(Workspace.prototype, {
        openLinkText(old) {
            return function (linktext: string, sourcePath: string, newLeaf?: PaneType | boolean, openViewState?: OpenViewState) {
                if (!newLeaf) { // respect `newLeaf` when it's not `false`
                    const { path } = parseLinktext(linktext);
                    const file = app.metadataCache.getFirstLinkpathDest(path, sourcePath);

                    if (file && file.extension === 'pdf') {
                        const { exists, promise } = lib.workspace.openPDFLinkTextInExistingLeafForTargetPDF(linktext, sourcePath, openViewState, file);
                        if (exists) return promise;
                    }
                }

                return old.call(this, linktext, sourcePath, newLeaf, openViewState);
            };
        }
    }));

    plugin.patchStatus.workspace = true;
};
