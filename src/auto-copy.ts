import { PDFPlusComponent } from 'lib/component';


export class AutoCopyMode extends PDFPlusComponent {
    /** Annotator Plus: no ribbon icon. Auto-copy can still be toggled with its command. */
    iconEl: HTMLElement | null = null;

    toggle(enable?: boolean) {
        enable = enable ?? !this.settings.autoCopy;
        enable ? this.enable() : this.disable();
    }

    enable() {
        this.settings.autoCopy = true;
        this.plugin.saveSettings();
        this.load();
    }

    disable() {
        this.settings.autoCopy = false;
        this.plugin.saveSettings();
        this.unload();
    }

    onload() {
        this.iconEl?.addClass('is-active');
    }

    onunload() {
        this.iconEl?.removeClass('is-active');
    }
}
