// Never content, so never made inert: silencing them changes nothing.
const NOT_CONTENT = new Set(["SCRIPT", "STYLE", "LINK", "TEMPLATE", "NOSCRIPT"]);

/**
 * Makes everything outside `root` inert (out of the tab order and the
 * accessibility tree) while a modal covers the page: the siblings of `root`
 * and of each of its ancestors up to <body>, so it holds whatever the layout
 * wraps the modal in. Returns the undo, which restores only what this call
 * silenced, never something already inert for its own reason. Without it, Tab
 * walked on from the menu drawer into the page under its scrim.
 */
export function silenceOutside(root: HTMLElement | null): () => void {
  const silenced: Element[] = [];
  for (let node: HTMLElement | null = root; node?.parentElement; node = node.parentElement) {
    if (node === document.body) break;
    for (const sibling of node.parentElement.children) {
      if (sibling === node || sibling.hasAttribute("inert") || NOT_CONTENT.has(sibling.tagName)) continue;
      sibling.setAttribute("inert", "");
      silenced.push(sibling);
    }
  }
  return () => {
    for (const element of silenced) element.removeAttribute("inert");
  };
}
