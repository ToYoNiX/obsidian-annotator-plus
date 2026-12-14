import { Command, Notice, WorkspaceLeaf, setIcon } from 'obsidian';

import { PDFPlusLibSubmodule } from './submodule';
import { SidebarView } from 'pdfjs-enums';
import { showContextMenuAtSelection } from 'context-menu';


export class PDFPlusCommands extends PDFPlusLibSubmodule {
    commands: Record<string, Command>;

    constructor(...args: ConstructorParameters<typeof PDFPlusLibSubmodule>) {
        super(...args);

        const commandArray: Command[] = [
            {
                id: 'annotate-selection',
                name: 'Annotate selection',
                checkCallback: (checking) => this.annotate(checking)
            }, {
                id: 'open-linked-notes',
                name: 'Open the notes linked to this PDF',
                checkCallback: (checking) => this.openLinkedNotes(checking)
            }, {
                id: 'context-menu',
                name: 'Show context menu at selection',
                checkCallback: (checking) => this.showContextMenu(checking)
            }, {
                id: 'outline',
                name: 'Show outline',
                checkCallback: (checking) => this.showOutline(checking)
            }, {
                id: 'thumbnail',
                name: 'Show thumbnail',
                checkCallback: (checking) => this.showThumbnail(checking)
            }, {
                id: 'close-sidebar',
                name: 'Close PDF sidebar',
                checkCallback: (checking) => this.closeSidebar(checking)
            }, {
                id: 'toggle-sidebar',
                name: 'Toggle PDF sidebar',
                checkCallback: (checking) => this.toggleSidebar(checking)
            }, {
                id: 'fit-width',
                name: 'Fit width',
                checkCallback: (checking) => this.setScaleValue(checking, 'page-width')
            }, {
                id: 'fit-height',
                name: 'Fit height',
                checkCallback: (checking) => this.setScaleValue(checking, 'page-height')
            }, {
                id: 'zoom-in',
                name: 'Zoom in',
                checkCallback: (checking) => this.zoom(checking, true)
            }, {
                id: 'zoom-out',
                name: 'Zoom out',
                checkCallback: (checking) => this.zoom(checking, false)
            }, {
                id: 'adapt-to-theme',
                name: 'Adapt to theme',
                checkCallback: (checking) => this.toggleAdaptToTheme(checking, true)
            }, {
                id: 'not-adapt-to-theme',
                name: 'Don\'t adapt to theme',
                checkCallback: (checking) => this.toggleAdaptToTheme(checking, false)
            }, {
                id: 'toggle-adapt-to-theme',
                name: 'Toggle "adapt to theme"',
                checkCallback: (checking) => this.toggleAdaptToTheme(checking)
            }, {
                id: 'go-to-page',
                name: 'Go to page',
                checkCallback: (checking) => this.focusAndSelectPageNumberEl(checking)
            }
        ];

        this.commands = {};
        for (const command of commandArray) {
            this.commands[command.id] = command;
        }
    }

    registerCommands() {
        Object.values(this.commands).forEach((command) => {
            this.plugin.addCommand(this.plugin.obsidianHasFocusBug ? this.restorePDFLeafFocus(command) : command);
        });
    }

    restorePDFLeafFocus(command: Command): Command {
        // Temporary workaround for the Obsidian bug
        // https://forum.obsidian.md/t/pdf-view-loses-focus-after-closing-command-palette-causing-some-commands-to-fail-to-run/97973/7
        const original = command.checkCallback;
        if (!original) return command;

        let activePDFLeaf: WorkspaceLeaf | null = null;

        return {
            ...command,
            checkCallback: (checking: boolean) => {
                if (checking) {
                    activePDFLeaf = this.lib.workspace.getActivePDFView()?.leaf ?? null;
                    return original(checking);
                }
                if (activePDFLeaf && activePDFLeaf !== this.app.workspace.activeLeaf) {
                    this.app.workspace.setActiveLeaf(activePDFLeaf, { focus: true });
                    activePDFLeaf = null;
                }
                return original(checking);
            }
        };
    }

    getCommand(id: string) {
        if (id.startsWith(this.plugin.manifest.id + ':')) {
            id = id.slice(this.plugin.manifest.id.length + 1);
        }
        return this.commands[id];
    }

    listCommands() {
        return Object.values(this.commands);
    }

    listCommandNames() {
        return Object.values(this.commands)
            .map((command) => this.stripCommandNamePrefix(command.name));
    }

    stripCommandNamePrefix(name: string) {
        if (name.startsWith(this.plugin.manifest.name + ': ')) {
            return name.slice(this.plugin.manifest.name.length + 2);
        }
        return name;
    }

    annotate(checking: boolean) {
        if (this.lib.annotate.annotateSelection(checking)) return true;

        const info = this.lib.copyLink.getAnnotationLinkInfo();
        if (!info) return false;
        if (!checking) {
            const { child, copyButtonEl, page, id } = info;
            this.lib.annotate.annotateAnnotation(child, page, id);
            setIcon(copyButtonEl, 'lucide-check');
        }
        return true;
    }

    openLinkedNotes(checking: boolean) {
        const file = this.lib.workspace.getActivePDFView()?.file;
        if (!file) return false;

        if (!checking) {
            const notes = this.lib.annotate.getTargets(file);
            if (!notes.length) {
                new Notice(`${this.plugin.manifest.name}: No note links to "${file.name}" in ${this.lib.annotate.getPropertyNames().map((p) => `"${p}"`).join(' or ')}.`);
                return true;
            }
            (async () => {
                for (const note of notes) {
                    const leaf = this.lib.workspace.getExistingLeafForMarkdownFile(note);
                    if (leaf) {
                        await this.lib.workspace.revealLeaf(leaf);
                        continue;
                    }
                    await this.lib.workspace.getLeaf(this.settings.howToOpenAutoFocusTargetIfNotOpened === 'hover-editor' ? 'right' : this.settings.howToOpenAutoFocusTargetIfNotOpened).openFile(note, { active: false });
                }
            })();
        }
        return true;
    }

    // TODO: A better, more concise function name 😅

    showOutline(checking: boolean) {
        const pdfViewer = this.lib.getObsidianViewer(true);
        if (!pdfViewer) return false;

        const el = pdfViewer.dom?.containerEl;

        if (!pdfViewer.isEmbed || (el && el.contains(el.doc.activeElement))) {
            const sidebar = pdfViewer?.pdfSidebar;
            if (sidebar) {
                if (!sidebar.haveOutline) return false;
                if (sidebar.isOpen && sidebar.active === 2) {
                    if (this.settings.closeSidebarWithShowCommandIfExist) {
                        if (!checking) sidebar.close();
                        return true;
                    }
                    return false;
                }
                if (!checking) {
                    sidebar.switchView(SidebarView.OUTLINE, true);
                }
                return true;
            }
        }

        if (this.settings.executeBuiltinCommandForOutline) {
            if (!this.app.internalPlugins.plugins['outline'].enabled) {
                return false;
            }
            if (!checking) {
                this.app.commands.executeCommandById('outline:open');
            }
            return true;
        }

        return false;
    }

    showThumbnail(checking: boolean) {
        const sidebar = this.lib.getObsidianViewer(true)?.pdfSidebar;
        if (!sidebar) return false;
        if (sidebar.isOpen && sidebar.active === 1) {
            if (this.settings.closeSidebarWithShowCommandIfExist) {
                if (!checking) sidebar.close();
                return true;
            }
            return false;
        }
        if (!checking) {
            sidebar.switchView(SidebarView.THUMBS, true);
        }
        return true;
    }

    closeSidebar(checking: boolean) {
        const sidebar = this.lib.getObsidianViewer(true)?.pdfSidebar;
        if (!sidebar) return false;
        if (!sidebar.isOpen) return false;
        if (!checking) {
            sidebar.close();
        }
        return true;
    }

    toggleSidebar(checking: boolean) {
        const sidebar = this.lib.getObsidianViewer(true)?.pdfSidebar;
        if (!sidebar) return false;
        if (!checking) {
            sidebar.isOpen ? sidebar.close() : sidebar.open();
        }
        return true;
    }

    setScaleValue(checking: boolean, scaleValue: 'page-width' | 'page-height') {
        const pdfViewer = this.lib.getPDFViewer(true);
        if (!pdfViewer) return false;
        if (!checking) pdfViewer.currentScaleValue = scaleValue;
        return true;
    }

    zoom(checking: boolean, zoomIn: boolean) {
        const pdfViewer = this.lib.getObsidianViewer(true);
        if (!pdfViewer) return false;

        const el = pdfViewer.dom?.containerEl;
        if (!pdfViewer.isEmbed || (el && el.contains(el.doc.activeElement))) {
            if (pdfViewer) {
                if (!checking) {
                    zoomIn ? pdfViewer.zoomIn() : pdfViewer.zoomOut();
                }
                return true;
            }
        }

        if (this.settings.executeFontSizeAdjusterCommand) {
            const id = zoomIn ? 'font-size:increment-font-size' : 'font-size:decrement-font-size';
            if (this.app.commands.findCommand(id)) {
                if (!checking) this.app.commands.executeCommandById(id);
                return true;
            }
        }

        if (this.settings.executeBuiltinCommandForZoom) {
            const id = zoomIn ? 'window:zoom-in' : 'window:zoom-out';
            if (!this.app.commands.findCommand(id)) return false;
            if (!checking) this.app.commands.executeCommandById(id);
            return true;
        }

        return false;
    }

    toggleAdaptToTheme(checking: boolean, enable?: boolean) {
        const child = this.lib.getPDFViewerChild(true);
        if (!child) return false;

        const enabledNow = !!this.app.loadLocalStorage('pdfjs-is-themed');
        if (typeof enable === 'boolean') {
            if ((enable && enabledNow) || (!enable && !enabledNow)) {
                return false;
            }
        }
        enable = enable ?? !enabledNow;

        if (!checking) {
            this.app.saveLocalStorage('pdfjs-is-themed', enable ? 'true' : null);
            child.onCSSChange();
        }

        return true;
    }

    focusAndSelectPageNumberEl(checking: boolean) {
        const toolbar = this.lib.getToolbar(true);
        if (!toolbar) return false;
        if (!checking) {
            toolbar.pageInputEl.focus();
            toolbar.pageInputEl.select();
        }
        return true;
    }

    showContextMenu(checking: boolean) {
        const child = this.lib.getPDFViewerChild(true);
        if (!child) return false;

        const doc = child.containerEl.doc;

        const selection = doc.getSelection();
        if (!selection || !selection.focusNode || selection.isCollapsed) return false;

        if (!checking) showContextMenuAtSelection(this.plugin, child, selection);

        return true;
    }
}
