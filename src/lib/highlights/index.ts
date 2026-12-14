import PDFPlus from 'main';
import { HighlightGeometryLib } from './geometry';
import { ViewerHighlightLib } from './viewer';
import { PDFPlusLibSubmodule } from '../submodule';


export class HighlightLib extends PDFPlusLibSubmodule {
    geometry: HighlightGeometryLib;
    viewer: ViewerHighlightLib;

    constructor(public plugin: PDFPlus) {
        super(plugin);
        this.geometry = new HighlightGeometryLib(plugin);
        this.viewer = new ViewerHighlightLib(plugin);
    }
}
