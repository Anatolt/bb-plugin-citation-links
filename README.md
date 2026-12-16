# Citation Links

Turn raw Codex file citations into clickable links in BB chats.

Codex sometimes returns `:codex-file-citation{path="…" purpose="…"}` instead of a Markdown link. BB currently displays that directive as raw text ([upstream issue #2933](https://github.com/get-bb/bb/issues/2933)). Citation Links renders its destination as a readable link, including in existing messages.

## Before and after

These are screenshots of the same English sample message in BB, with the plugin disabled and enabled. The document ID and file path are fictional; no private conversation or document is included.

**Before — raw citation directives**

![BB displaying raw Codex citations without Citation Links](screenshots/before.jpg)

**After — clickable links, with worksheet and cell range preserved**

![The same message with a presentation link and a spreadsheet reference](screenshots/after.jpg)

## Install

In BB, install **Citation Links** from the community marketplace once its listing has appeared. To install this release directly:

```sh
bb plugin install git:https://github.com/Anatolt/bb-plugin-citation-links.git@v0.1.0
```

Compatible with BB 0.52.0 and Plugin SDK 0.6.255 or newer. No account, external service, or subscription is required. Enable the plugin and reopen a chat if needed.

To disable it, use Settings → Installed plugins → Citation Links, or:

```sh
bb plugin disable citation-links
bb plugin enable citation-links
```

## What it handles

- Google Slides, Sheets and Docs links receive readable labels.
- Other HTTP(S) destinations remain clickable.
- Local and remote files open through BB's own file preview, with workspace, host and thread-storage identity preserved.
- Spreadsheet sheet names and cell ranges stay in the link label; the original attributes stay in its tooltip.
- Existing messages and complete citations appearing during a streamed response are handled.
- Code examples, user messages, incomplete directives and unsupported URL schemes remain literal.

The plugin does not fetch document contents, edit conversation history, or add agent instructions. Copy message and exports still contain the original directives. Disabling it restores the original display.

## Limits

This is a display workaround, not a core BB renderer fix. It depends on BB's `data-timeline-row-id`, `data-message-column`, and `data-markdown-preview` DOM markers. A future BB UI change may require an update. Nested agent messages without a message metadata slot are outside its scope. A file whose machine cannot be resolved is displayed as a plain path.

Verified on BB 0.52.0 on macOS and in the owner's mobile BB client. The presentation citation and a local file opening in BB's preview were checked in live conversations. This does not claim coverage of every native mobile version.

## Develop

```sh
npm ci --include=dev --ignore-scripts
npm run check
npm test
bb plugin build
bb plugin install .
```

After edits, run `bb plugin build` and `bb plugin reload citation-links`.

The frontend mounts a decoration per realized assistant message using `experimental_messageMetadata`. It observes only that message's timeline row, preserves React's original text nodes, adds plugin-owned sibling containers, and renders BB's `UrlLink` / `experimental_FileLink` through React portals. Every observer and inserted node is removed on cleanup.

Nine tests cover parsing, unsafe schemes, file target resolution, incomplete streaming output, replacement and removal of messages, React rerenders and portals, and restoring raw text on disable. Type checks and `bb plugin build` are also required before release.

## License

MIT. This is a community plugin, not an official BB fix.
