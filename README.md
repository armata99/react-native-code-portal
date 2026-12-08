# react-native-code-portal

Tap any view in your running React Native app and jump straight to the JSX that
rendered it. You can open that line in VS Code, or send it to Claude Code as
context. It only runs in development: release bundles never include it.

<!-- GIF 1: turn capture on from the dev menu, tap a few views, watch the highlight and the toolbar's file:line update -->
> 🎬 **GIF placeholder: tap to inspect.** Save it as `docs/tap-to-inspect.gif` and replace this block with `![Tap to inspect](docs/tap-to-inspect.gif)`.

## Features

- **Tap to inspect.** Tap a view to highlight it and see its component name and
  `file:line` in a small floating toolbar.
- **Open in VS Code.** The `</>` button opens that line in the editor and brings
  the project's VS Code window to the front.
- **Send to Claude Code.** The Claude button hands the source line to Claude
  Code in VS Code, through the companion extension.
- **Go to usage.** For a reusable component, the arrow button beside `</>`
  jumps to the line that renders it, as well as where it is defined.
- **Stays out of the way.** The toolbar is compact and draggable, and it works
  in RTL apps. Toggle capture from the dev menu.

<!-- GIF 2: tap a view, press </>, VS Code comes forward with the line selected -->
> 🎬 **GIF placeholder: open in VS Code.** Save it as `docs/open-in-vscode.gif` and replace this block with `![Open in VS Code](docs/open-in-vscode.gif)`.

## Requirements

- React Native with the New Architecture (tested on 0.87)
- Metro and Babel (the default React Native toolchain)
- **Yarn 2 or later.** The package fixes a bug in `@rn-dev-inspector/rn-compat`
  through Yarn's `patch:` protocol, which npm and pnpm do not understand.
- VS Code, plus the [Claude Code extension](https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code)
  for the Claude handoff

## Installation

```sh
yarn add --dev react-native-code-portal
```

### 1. Babel

Add the plugin for development builds. It tags every JSX element with where it
is written.

```js
// babel.config.js
module.exports = api => {
  const isRelease = api.env('production');
  const isTest = api.env('test');

  return {
    presets: ['module:@react-native/babel-preset'],
    plugins: [
      ...(isRelease || isTest
        ? []
        : [['react-native-code-portal/babel-plugin', {injectTestId: false}]]),
      // other plugins
    ],
  };
};
```

`injectTestId: false` matters. Fabric never flattens a `View` that has a
`testID`, so with test IDs injected, layout-only views turn into real views and
can take their siblings' taps.

### 2. Metro

```js
// metro.config.js
const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');
const {withCodePortal, withInspectorCompat} = require('react-native-code-portal/metro');

const config = {};

module.exports = withCodePortal(withInspectorCompat(mergeConfig(getDefaultConfig(__dirname), config)), {
  // opens files in the VS Code window that shows this project
  editor: `code "${__dirname}"`,
  cwd: __dirname,
});
```

### 3. App entry

Wrap the registered root in `index.js`. No screen or navigation code needs to
change.

```js
// index.js
import {AppRegistry} from 'react-native';
import App from './App';
import {name as appName} from './app.json';

// Metro removes __DEV__ branches from release bundles, so Code Portal never ships
const Root = __DEV__ ? require('react-native-code-portal').withCodePortal(App) : App;

AppRegistry.registerComponent(appName, () => Root);
```

Restart Metro with `--reset-cache` after the setup, so every file is
transformed again with the Babel plugin.

### 4. VS Code extension (for Claude Code)

The Claude handoff goes through a small companion extension in
[`vscode-extension`](vscode-extension):

```sh
cd vscode-extension
npx --yes @vscode/vsce package --out code-portal.vsix
code --install-extension code-portal.vsix
```

The extension polls Metro at `http://127.0.0.1:8081`. Change
**Code Portal: Metro Url** in VS Code settings if Metro runs somewhere else.
**Code Portal: Handoff Mode** chooses how the line reaches Claude: `selection`
(the default), `chat`, or `both`. See the
[extension's README](vscode-extension/README.md) for details.

<!-- GIF 3: tap a view, press the Claude button, Claude Code opens in VS Code with the line attached -->
> 🎬 **GIF placeholder: send to Claude Code.** Save it as `docs/send-to-claude.gif` and replace this block with `![Send to Claude Code](docs/send-to-claude.gif)`.

## Usage

1. Open the dev menu and choose **Toggle Code Portal**.
2. Tap any view. It is highlighted, and the toolbar shows its name and source.
3. Press `</>` to open the line in VS Code, or press the Claude button to send
   it to Claude Code.
4. For a reused component, press the arrow button (**Go to usage**) to open
   the line that renders it. Tap the path to expand it.
5. Drag the toolbar by its grip. Press `⊘` to stop capturing.

Only the VS Code window that has the Metro project open receives the
selection, so other windows stay untouched.

<!-- GIF 4: tap inside a reused component, press Go to usage, VS Code jumps to the usage; drag the toolbar around -->
> 🎬 **GIF placeholder: go to usage and drag.** Save it as `docs/go-to-usage.gif` and replace this block with `![Go to usage](docs/go-to-usage.gif)`.

## Example app

[`example`](example) is a React Native 0.87 app wired to this repository's
source. The repository uses Yarn and ships its own copy
(`.yarn/releases/yarn-3.6.4.cjs`), so any `yarn` command in this repository
runs that version.

```sh
yarn install
cd example
yarn start            # Metro
yarn android          # or: cd ios && pod install && cd .. && yarn ios
```

Open the **repository root** in VS Code. The example points Metro and the
Babel plugin at it, so source paths read like `example/src/App.tsx`. Because
Yarn cannot link a workspace root into one of its own workspaces, the example
loads the library through relative paths instead of the package name. Its
config files mark the two lines an installed app writes differently.

## How it works

| File | Role |
| --- | --- |
| `babel-plugin.js` | Tags JSX elements with `Name@file:line:column` source props |
| `Inspector.js` | Capture layer: takes taps in development and draws the highlight |
| `hierarchy.js` | Turns the view hierarchy under a tap into source locations and call sites |
| `Toolbar.js` | The draggable toolbar |
| `editorActions.js` | Asks Metro to open the editor, or queues a selection for Claude |
| `metro.js` | Metro middleware for the routes in `routes.js` |
| `patches/` | Fixes `@rn-dev-inspector/rn-compat`, whose shim dropped every caller location |
| `vscode-extension/` | Polls Metro and hands selections to Claude Code |

## Credits

The source picker is adapted from
[React Native Dev Inspector](https://github.com/VaheSaroyan/react-native-dev-inspector)
(MIT, see [`LICENSE.third-party`](LICENSE.third-party)). The toolbar uses a
rasterized Claude mark from the
[Claude Platform docs](https://platform.claude.com/docs/en/manage-claude/oauth-apps/linked-billing/link-button).

## License

[MIT](LICENSE)
