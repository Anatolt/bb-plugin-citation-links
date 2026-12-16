import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  definePluginApp, UrlLink, experimental_FileLink as FileLink,
  experimental_useThread as useThread, experimental_useEnvironment as useEnvironment,
  type ExperimentalMessageMetadataProps,
} from "@get-bb/plugin-sdk/app";
import { decorateCitations, type CitationSlot } from "./src/decorate";
import { resolveFileTarget, type Citation } from "./src/citations";

const linkStyle = { textDecoration: "underline", textUnderlineOffset: "3px", overflowWrap: "anywhere" as const };

function LocalCitation({ citation, threadId }: { citation: Citation; threadId: string }) {
  const { thread } = useThread(threadId);
  const { environment } = useEnvironment(thread?.environmentId ?? "");
  if (citation.destination.kind !== "file") return null;
  const target = resolveFileTarget(citation.destination.path, {
    environmentId: thread?.environmentId ?? null,
    environmentPath: environment?.path ?? null,
    hostId: environment?.hostId ?? null,
  });
  return target ? <FileLink target={target} title={citation.title} style={linkStyle}>{citation.label}</FileLink>
    : <span title={`${citation.title}\nThe file's machine could not be determined`}>{citation.destination.path}</span>;
}

function CitationLinks({ message }: ExperimentalMessageMetadataProps) {
  const marker = useRef<HTMLSpanElement>(null);
  const [slots, setSlots] = useState<CitationSlot[]>([]);
  useLayoutEffect(() => {
    const row = marker.current?.closest<HTMLElement>("[data-timeline-row-id]");
    if (!row) return;
    return decorateCitations(row, setSlots);
  }, [message.id]);
  return <>
    <span ref={marker} hidden aria-hidden="true" data-citation-links-marker="" />
    {slots.map(({ id, element, citation }) => createPortal(
      citation.destination.kind === "url"
        ? <UrlLink href={citation.destination.url} title={citation.title} style={linkStyle}>{citation.label}</UrlLink>
        : <LocalCitation citation={citation} threadId={message.threadId} />,
      element, id,
    ))}
  </>;
}

export default definePluginApp((app) => {
  app.slots.experimental_messageMetadata({
    id: "citation-links",
    placement: "actionRow",
    component: (props) => props.message.role === "assistant" ? <CitationLinks {...props} /> : null,
  });
});
