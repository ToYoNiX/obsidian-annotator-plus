import { PDFDict } from '@cantoo/pdf-lib';

import { NameTree } from './name-or-number-trees';


// TODO: move destination-related methods in src/lib/index.ts to this file

export class PDFNamedDestinations {
    tree: NameTree | null = null;
    dict: PDFDict | null = null;

}
