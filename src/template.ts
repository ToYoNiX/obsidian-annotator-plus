import { TFile } from 'obsidian';
import * as obsidian from 'obsidian';

import PDFPlus from 'main';


export class TemplateProcessor {
    constructor(public plugin: PDFPlus, public variables: Record<string, any>) { }

    setVariable(name: string, value: any) {
        this.variables[name] = value;
    }

    evalPart(expr: string) {
        // avoid direct eval
        const evaluated = new Function(...Object.keys(this.variables), `return ${expr};`)(...Object.values(this.variables));
        if (evaluated === undefined) {
            throw Error(`The expression "${expr}" cannot be evaluated.`);
        }
        return evaluated;
    }

    evalTemplate(template: string) {
        return template.replace(/{{(.*?)}}/g, (match, expr) => this.evalPart(expr));
    }
}

export class PDFPlusTemplateProcessor extends TemplateProcessor {
    constructor(plugin: PDFPlus, variables: {
        file: TFile,
        page: number,
        pageLabel: string,
        pageCount: number,
        text: string,
        [key: string]: any,
    }) {
        const { app } = plugin;

        // colorName is an alias for color
        if ('colorName' in variables) {
            variables.color = variables.colorName;
        }

        super(plugin, {
            ...variables,
            app,
            obsidian,
            pdf: variables.file,
            folder: variables.file.parent,
            selection: variables.text,
        });
    }
}
