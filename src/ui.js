// Bundled UI helpers. GPL-3.0, tongsun99, 2026-12-14.
export const field = id => document.getElementById(id);

export function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

export function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', 'icons.svg#' + name);
    svg.append(use);
    return svg;
}

export function initIcons() {
    for (const node of document.querySelectorAll('[data-icon]')) {
        node.prepend(icon(node.dataset.icon));
    }
}

export function marker(group) {
    const node = element('span', 'marker');
    node.dataset.color = group?.color || 'grey';
    return node;
}
