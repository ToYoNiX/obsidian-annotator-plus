import { Component, Platform } from 'obsidian';


// Taken from app.js
export function isMouseEventExternal(evt: MouseEvent, el: HTMLElement) {
    return !evt.relatedTarget || (isTargetElement(evt, evt.relatedTarget) && !el.contains(evt.relatedTarget));
}

function instanceofInWindow(obj: any, win: Window, className: string): boolean {
    // See:
    // - https://obsidian.md/blog/how-to-update-plugins-to-support-pop-out-windows/
    // - https://forum.obsidian.md/t/why-file-in-clipboardevent-is-not-an-instanceof-file-for-notes-opened-in-new-window/76648/3
    // @ts-ignore
    const constructor: new () => any = win[className];
    return obj instanceof constructor;
}

/**
 * `target instanceof Node` but it works in popout windows as well.
 * @param evt 
 * @param target We need to pass this explicitly in order to make TypeScript happy!!
 * @returns 
 */
export function isTargetNode(evt: UIEvent, target: EventTarget | null): target is Node {
    return !!target && (target instanceof Node || instanceofInWindow(target, evt.win, 'Node'));
}

/**
 * `target instanceof Element` but it works in popout windows as well.
 * @param evt 
 * @param target We need to pass this explicitly in order to make TypeScript happy!!
 * @returns 
 */
export function isTargetElement(evt: UIEvent, target: EventTarget | null): target is Element {
    return !!target && (target instanceof Element || instanceofInWindow(target, evt.win, 'Element'));
}

/**
 * `target instanceof HTMLElement` but it works in popout windows as well.
 * @param evt 
 * @param target We need to pass this explicitly in order to make TypeScript happy!!
 * @returns 
 */
export function isTargetHTMLElement(evt: UIEvent, target: EventTarget | null): target is HTMLElement {
    return !!target && (target instanceof HTMLElement || instanceofInWindow(target, evt.win, 'HTMLElement'));
}

export function showChildElOnParentElHover(config: {
    parentEl: HTMLElement,
    createChildEl: () => HTMLElement | null,
    removeChildEl: (childEl: HTMLElement) => any,
    component?: Component,
    timeout?: number,
}) {
    const { parentEl, createChildEl, removeChildEl, component: parentComponent, timeout } = config;

    const onParentElMouseOver = (evt: MouseEvent) => {
        if (isMouseEventExternal(evt, parentEl)) {
            let isParentHovered = true;
            let isChildHovered = false;

            const childEl = createChildEl();

            const component = new Component();
            parentComponent?.addChild(component);
            component.register(() => childEl && removeChildEl(childEl));
            component.load();

            const requestCheck = () => setTimeout(() => {
                if (!isParentHovered && !isChildHovered) {
                    component.unload();
                }
            }, timeout ?? 120);

            const onParentMouseOut = (evt: MouseEvent) => {
                if (isMouseEventExternal(evt, parentEl)) {
                    isParentHovered = false;
                    requestCheck();
                }
            };
            component.registerDomEvent(parentEl, 'mouseout', onParentMouseOut);

            if (childEl) {
                component.registerDomEvent(childEl, 'mouseover', (evt) => {
                    if (isMouseEventExternal(evt, childEl)) {
                        isChildHovered = true;

                        const onChildMouseOut = (evt: MouseEvent) => {
                            if (isMouseEventExternal(evt, childEl)) {
                                isChildHovered = false;
                                requestCheck();
                            }
                        };
                        component.registerDomEvent(childEl, 'mouseout', onChildMouseOut);
                    }
                });
            }
        }
    };

    parentEl.addEventListener('mouseover', onParentElMouseOver);
}

export function dispatchMouseEvent(target: HTMLElement, type: keyof HTMLElementEventMap, options?: MouseEventInit) {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, ...options }));
}

export function hover(target: HTMLElement, mod?: boolean, options?: MouseEventInit) {
    options ??= {};
    if (mod) {
        options[Platform.isMacOS ? 'metaKey' : 'ctrlKey'] = true;
    }
    const { x, y } = target.getBoundingClientRect();
    dispatchMouseEvent(target, 'mouseover', {
        // @ts-ignore
        doc: target.doc,
        clientX: x,
        clientY: y,
        ...options
    });
}


export function selectDoubleClickedWord(evt: MouseEvent) {
    const doc = evt.doc;

    const selection = doc.getSelection();
    if (!selection) return;

    let range = null;

    if (doc.caretRangeFromPoint) {
        range = doc.caretRangeFromPoint(evt.clientX, evt.clientY);
    } else if (doc.caretPositionFromPoint) {
        const pos = doc.caretPositionFromPoint(evt.clientX, evt.clientY);
        if (!pos) return;
        range = doc.createRange();
        range.setStart(pos.offsetNode, pos.offset);
        range.collapse(true);
    }

    if (!range) return;

    selection.removeAllRanges();
    selection.addRange(range);

    selection.modify('move', 'backward', 'word');
    selection.modify('extend', 'forward', 'word');
}

export function selectTrippleClickedTextLayerNode(evt: MouseEvent) {
    if (evt.detail < 3) return;
    
    if (!isTargetNode(evt, evt.target)) return;

    const textLayerNode = evt.target.nodeName === 'SPAN' ? evt.target : evt.target.parentElement;
    if (!textLayerNode || !textLayerNode.instanceOf(HTMLSpanElement) || !textLayerNode.hasClass('textLayerNode')) return;

    const selection = evt.win.getSelection();
    if (!selection) return;

    const range = evt.doc.createRange();
    range.selectNodeContents(textLayerNode);
    selection.removeAllRanges();
    selection.addRange(range);
}
