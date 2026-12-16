Citation Links turns raw Codex file citation directives into readable, clickable links inside BB assistant messages, including older conversations.

Google Slides, Sheets and Docs links receive short labels. Local files open through BB's own preview panel, with workspace, host and thread-storage identity preserved. Spreadsheet sheet names and ranges remain visible.

## How it works

The screenshots show the same English sample message with the plugin disabled and enabled. Document IDs and file paths are fictional. The plugin changes only the rendered view: it does not fetch document contents, edit conversation history, or add model instructions. Code examples and user messages stay unchanged. Disabling it restores the original display.

## Requirements and limits

Requires BB 0.52.0 and Plugin SDK 0.6.255 or newer. No account, external service, or subscription is needed. This is a community workaround for [BB issue 2933](https://github.com/get-bb/bb/issues/2933) and depends on the chat's current DOM structure. Message copying and exports still use the original text. Nested agent messages without a metadata slot are not handled. Verified on macOS and in the owner's mobile BB client; not every native mobile version has been tested.
