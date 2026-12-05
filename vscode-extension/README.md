# Code Portal for VS Code

This companion extension receives a selected source location from Code Portal,
opens or focuses Claude Code, then selects the source line so Claude's editor
selection tracking can attach it as context without inserting a file path in
the chat input.

Set **Code Portal: Handoff Mode** in VS Code settings to `selection`, `chat`, or
`both`. The default is `selection`.

## Install locally

From this folder, package the extension and install the generated VSIX:

```sh
npx --yes @vscode/vsce package --out code-portal.vsix
code --install-extension code-portal.vsix
```

Keep VS Code open with the app project and Metro running. The extension polls
Metro at `http://127.0.0.1:8081` by default. Change **Code Portal: Metro Url** in
VS Code settings if Metro uses another port or address. Every window with the
extension polls, but Metro hands a selection only to the window whose folder is
the Metro project, and that window brings itself to the front. The app's Code Portal
button is available only in development builds.
