export type CitationDestination =
  | { kind: "url"; url: string }
  | { kind: "file"; path: string };

export interface Citation {
  start: number;
  end: number;
  source: string;
  attributes: Readonly<Record<string, string>>;
  destination: CitationDestination;
  label: string;
  title: string;
}

const marker = ":codex-file-citation{";

function destination(path: string): CitationDestination | null {
  if (!path || path !== path.trim() || /[\u0000-\u001f\u007f]/u.test(path)) return null;
  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path);
      return url.hostname && !url.username && !url.password
        ? { kind: "url", url: url.href }
        : null;
    } catch { return null; }
  }
  // An absolute Windows path is a file, not a URI scheme.
  if (path.split(/[\\/]/u).some((part) => part === "..")) return null;
  if (/^[A-Za-z]:[\\/]/u.test(path)) return { kind: "file", path };
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/u.test(path) || path.startsWith("//") || path.startsWith("\\\\")) return null;
  if (path.startsWith("~")) return null; // No host-dependent tilde expansion.
  return { kind: "file", path };
}

function safeDecode(value: string) {
  try { return decodeURIComponent(value); } catch { return value; }
}

function labelFor(target: CitationDestination, attrs: Record<string, string>) {
  let name: string;
  if (target.kind === "url") {
    const url = new URL(target.url);
    if (url.hostname === "docs.google.com" && url.pathname.startsWith("/presentation/")) name = "Open presentation";
    else if (url.hostname === "docs.google.com" && url.pathname.startsWith("/spreadsheets/")) name = "Open spreadsheet";
    else if (url.hostname === "docs.google.com" && url.pathname.startsWith("/document/")) name = "Open document";
    else name = safeDecode(url.pathname.split("/").filter(Boolean).at(-1) ?? url.hostname);
  } else {
    name = target.path.split(/[\\/]/u).filter(Boolean).at(-1) ?? target.path;
  }
  return [name, attrs.sheet, attrs.range].filter(Boolean).join(" · ");
}

/** Parse complete directives only; quoted braces and escaped quotes stay intact. */
export function parseCitations(text: string): Citation[] {
  const found: Citation[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const start = text.indexOf(marker, cursor);
    if (start < 0) break;
    cursor = start + marker.length;
    if (start > 0 && (text[start - 1] === ":" || text[start - 1] === "\\")) continue;
    const attrs: Record<string, string> = Object.create(null);
    let position = cursor;
    let valid = true;
    let closed = false;
    while (position < text.length) {
      while (/\s/u.test(text[position] ?? "") && position < text.length) position++;
      if (text[position] === "}") { position++; closed = true; break; }
      const key = /^[a-zA-Z_][\w-]*/u.exec(text.slice(position));
      if (!key) { valid = false; break; }
      position += key[0].length;
      while (/\s/u.test(text[position] ?? "") && position < text.length) position++;
      if (text[position++] !== "=") { valid = false; break; }
      while (/\s/u.test(text[position] ?? "") && position < text.length) position++;
      const quote = text[position];
      let value = "";
      if (quote === '"' || quote === "'") {
        position++;
        let valueClosed = false;
        while (position < text.length) {
          const char = text[position++];
          if (char === quote) { valueClosed = true; break; }
          if (char === "\\" && (text[position] === quote || text[position] === "\\")) value += text[position++];
          else value += char;
        }
        if (!valueClosed) { valid = false; break; }
      } else {
        const raw = /^[^\s{}"'=<>`]+/u.exec(text.slice(position));
        if (!raw) { valid = false; break; }
        value = raw[0]; position += value.length;
      }
      if (Object.hasOwn(attrs, key[0])) { valid = false; break; }
      attrs[key[0]] = value;
      if (position < text.length && !/[\s}]/u.test(text[position])) { valid = false; break; }
    }
    if (!valid || !closed) continue;
    cursor = position;
    const target = destination(attrs.path ?? "");
    if (!target) continue;
    found.push({
      start, end: position, source: text.slice(start, position), attributes: attrs,
      destination: target, label: labelFor(target, attrs),
      title: Object.entries(attrs).map(([key, value]) => `${key}: ${value}`).join("\n"),
    });
  }
  return found;
}

export type LiveFileTarget =
  | { kind: "workspace"; environmentId: string; path: string }
  | { kind: "host"; hostId: string; path: string }
  | { kind: "thread-storage"; threadId: string; path: string };

export function resolveFileTarget(path: string, context: {
  environmentId: string | null;
  environmentPath: string | null;
  hostId: string | null;
}): LiveFileTarget | null {
  const normalized = path.replaceAll("\\", "/");
  const storage = /(?:^|\/)\.bb\/thread-storage\/(thr_[a-z0-9]+)\/(.+)$/u.exec(normalized);
  if (storage && !storage[2].split("/").includes("..")) return { kind: "thread-storage", threadId: storage[1], path: storage[2] };
  const absolute = normalized.startsWith("/") || /^[A-Za-z]:\//u.test(normalized);
  if (!absolute) return context.environmentId ? { kind: "workspace", environmentId: context.environmentId, path } : null;
  const root = context.environmentPath?.replaceAll("\\", "/").replace(/\/$/u, "");
  if (root && context.environmentId && normalized.startsWith(`${root}/`)) {
    return { kind: "workspace", environmentId: context.environmentId, path: normalized.slice(root.length + 1) };
  }
  return context.hostId ? { kind: "host", hostId: context.hostId, path } : null;
}
