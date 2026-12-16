import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import React, { act, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { decorateCitations, type CitationSlot } from "../src/decorate";

const raw = ':codex-file-citation{path="https://docs.google.com/presentation/d/test" purpose="output"}';
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function fixture() {
  const dom = new JSDOM('<div id="root"></div>');
  const doc = dom.window.document;
  const root = doc.getElementById('root')!;
  root.innerHTML = '<div data-message-column="assistant"><div data-markdown-preview><p></p><pre><code></code></pre></div></div><div data-message-column="user"><div data-markdown-preview></div></div>';
  return { dom, doc, root, paragraph: root.querySelector('p')! };
}

test("decorate real BB markup while leaving examples and user messages untouched; restore on disable", async () => {
  const { dom, doc, root, paragraph } = fixture();
  const node = doc.createTextNode(`Before ${raw} after`);
  paragraph.append(node);
  root.querySelector('code')!.textContent = raw;
  root.querySelector('[data-message-column="user"] [data-markdown-preview]')!.textContent = raw;
  let slots: CitationSlot[] = [];
  const stop = decorateCitations(root, (next) => {
    slots = next;
    for (const slot of next) { slot.element.textContent = slot.citation.label; }
  });
  await tick();
  assert.equal(slots.length, 1);
  assert.equal(paragraph.firstChild, node, "the Text node React owns must retain identity");
  assert.equal(paragraph.textContent, 'Before Open presentation after');
  assert.equal(root.querySelector('code')!.textContent, raw);
  assert.equal(root.querySelector('[data-message-column="user"] [data-markdown-preview]')!.textContent, raw);
  stop();
  assert.equal(paragraph.textContent, `Before ${raw} after`);
  assert.equal(root.querySelectorAll('[data-citation-links-owned]').length, 0);
  dom.window.close();
});

test("streaming text updates, multiple citations, replacement, and removal do not duplicate or leave stale links", async () => {
  const { dom, doc, root, paragraph } = fixture();
  const node = doc.createTextNode(raw.slice(0, -1));
  paragraph.append(node);
  let slots: CitationSlot[] = [];
  const stop = decorateCitations(root, (next) => {
    slots = next;
    for (const slot of next) slot.element.textContent = slot.citation.label;
  });
  assert.equal(slots.length, 0);
  node.data = `${raw} + ${raw}`;
  await tick();
  assert.equal(slots.length, 2);
  assert.equal(paragraph.textContent, 'Open presentation + Open presentation');
  node.data = `New ${raw} final`;
  await tick();
  assert.equal(slots.length, 1);
  assert.equal(paragraph.textContent, 'New Open presentation final');
  node.data = 'No citations';
  await tick();
  assert.equal(slots.length, 0);
  assert.equal(paragraph.textContent, 'No citations');
  paragraph.textContent = raw;
  await tick();
  assert.equal(slots.length, 1);
  paragraph.firstChild!.remove();
  await tick();
  assert.equal(slots.length, 0);
  assert.equal(paragraph.textContent, '');
  stop(); dom.window.close();
});

test("React rerenders, portals, unmount and remount coexist with DOM decoration", async () => {
  const dom = new JSDOM('<div id="app"></div>', { url: 'https://bb.test/' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(document.getElementById('app')!);
  function Metadata() {
    const ref = useRef<HTMLSpanElement>(null);
    const [slots, setSlots] = useState<CitationSlot[]>([]);
    useLayoutEffect(() => decorateCitations(ref.current!.parentElement!, setSlots), []);
    return <><span ref={ref} hidden />{slots.map(({ id, element, citation }) => createPortal(<a href={citation.destination.kind === 'url' ? citation.destination.url : '#'}>{citation.label}</a>, element, id))}</>;
  }
  function Message({ text, enabled = true, rich = false }: { text: string; enabled?: boolean; rich?: boolean }) {
    return <div data-timeline-row-id="test">{enabled && <Metadata />}<div data-message-column="assistant"><div data-markdown-preview><p>{rich ? <><b>Heading </b>{text}<i> tail</i></> : text}</p></div></div></div>;
  }
  const render = async (text: string, enabled = true, rich = false) => {
    await act(async () => { root.render(<Message text={text} enabled={enabled} rich={rich} />); await tick(); });
  };
  await render(raw.slice(0, -1));
  assert.equal(document.querySelectorAll('a').length, 0);
  await render(raw);
  assert.equal(document.querySelectorAll('a').length, 1);
  await render(`start ${raw} end`);
  assert.equal(document.querySelector('p')!.textContent, 'start Open presentation end');
  await render(raw, true, true);
  assert.equal(document.querySelector('p')!.textContent, 'Heading Open presentation tail');
  await render(raw, false, true);
  assert.equal(document.querySelector('p')!.textContent, `Heading ${raw} tail`);
  await render(raw, true, true);
  assert.equal(document.querySelectorAll('a').length, 1);
  await render('replacement', true, true);
  assert.equal(document.querySelectorAll('a').length, 0);
  await act(async () => { root.unmount(); await tick(); });
  assert.equal(document.getElementById('app')!.textContent, '');
  dom.window.close();
});
