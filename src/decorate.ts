import { parseCitations, type Citation } from "./citations";

const owned = "data-citation-links-owned";
const markdown = '[data-message-column="assistant"] [data-markdown-preview]';
const excluded = `code, pre, a, textarea, script, style, [contenteditable], [${owned}]`;

export interface CitationSlot { id: number; element: HTMLSpanElement; citation: Citation }
interface Decoration { source: string; prefix: string; container: HTMLSpanElement; slots: CitationSlot[] }

/**
 * Keep React's original Text node in its original parent. Only alter its data
 * and insert our own sibling, so React can update/delete its node normally.
 * No database or provider history is changed.
 */
export function decorateCitations(root: HTMLElement, publish: (slots: CitationSlot[]) => void) {
  const doc = root.ownerDocument;
  const view = doc.defaultView!;
  const decorations = new Map<Text, Decoration>();
  let nextId = 0;
  let stopped = false;
  let snapshot: CitationSlot[] = [];

  const eligible = (node: Text) => {
    const parent = node.parentElement;
    return !!parent && !!parent.closest(markdown) && !parent.closest(excluded)
      && parent.closest('[data-message-column]')?.getAttribute("data-message-column") === "assistant";
  };

  const remove = (node: Text, decoration: Decoration, restore: boolean) => {
    if (restore && node.data === decoration.prefix) node.data = decoration.source;
    decoration.container.remove();
    decorations.delete(node);
  };

  const scan = (mutations: MutationRecord[] = []) => {
    if (stopped) return;
    observer.disconnect();
    try {
      const dirty = new Set(mutations.filter((m) => m.type === "characterData").map((m) => m.target));
      for (const [node, decoration] of decorations) {
        if (!root.contains(node) || !eligible(node)) remove(node, decoration, true);
        else if (dirty.has(node) || node.data !== decoration.prefix || decoration.container.previousSibling !== node) remove(node, decoration, false);
      }
      const walker = doc.createTreeWalker(root, view.NodeFilter.SHOW_TEXT);
      const candidates: Text[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node instanceof view.Text && !decorations.has(node) && node.data.includes(":codex-file-citation{") && eligible(node)) candidates.push(node);
      }
      for (const node of candidates) {
        const citations = parseCitations(node.data);
        if (!citations.length) continue;
        const source = node.data;
        const prefix = source.slice(0, citations[0].start);
        const container = doc.createElement("span");
        container.setAttribute(owned, "");
        container.dataset.bbPlugin = "citation-links";
        const slots: CitationSlot[] = [];
        let cursor = citations[0].start;
        for (const citation of citations) {
          container.append(doc.createTextNode(source.slice(cursor, citation.start)));
          const element = doc.createElement("span");
          element.setAttribute("data-citation-link-slot", "");
          container.append(element);
          slots.push({ id: ++nextId, element, citation });
          cursor = citation.end;
        }
        container.append(doc.createTextNode(source.slice(cursor)));
        node.after(container);
        node.data = prefix;
        decorations.set(node, { source, prefix, container, slots });
      }
      const next = Array.from(decorations.values()).flatMap((d) => d.slots);
      if (next.length !== snapshot.length || next.some((entry, i) => entry !== snapshot[i])) {
        snapshot = next;
        publish(next);
      }
    } finally {
      if (!stopped) observer.observe(root, { subtree: true, childList: true, characterData: true });
    }
  };

  const observer = new view.MutationObserver((mutations) => {
    // React portals live entirely in our own siblings; never observe ourselves.
    if (mutations.every((m) => (m.target.nodeType === 1 ? m.target as Element : m.target.parentElement)?.closest(`[${owned}]`))) return;
    scan(mutations);
  });
  scan();
  return () => {
    stopped = true;
    observer.disconnect();
    for (const [node, decoration] of decorations) remove(node, decoration, true);
  };
}
