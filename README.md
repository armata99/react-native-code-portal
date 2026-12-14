# react-native-code-portal

Tap any view in your React Native app to find the JSX that rendered it. Code
Portal highlights the view and shows its source location. Open that line in VS
Code or send it to Claude Code as context. It runs only in development and
does not ship in release bundles.

![Animated Code Portal demo](https://raw.githubusercontent.com/armata99/assets/master/react-native-code-portal/RNCP-demo.gif)

## Features

- **Tap to inspect.** Tap a view to highlight it and see its component name and
  `file:line` in the floating toolbar.
- **Open in VS Code.** The `</>` button opens the selected line in VS Code and
  brings the window for this project to the front.
- **Send to Claude Code.** The Claude button sends the source line to Claude
  Code in VS Code through the companion extension.
- **Go to usage.** For a reusable component, the arrow beside `</>` opens the
  line where it is rendered, along with the component's definition.
- **Stays out of the way.** The compact toolbar is draggable and works in RTL
  apps. Turn capture on or off from the dev menu.

## Requirements

- React Native with the New Architecture (tested with 0.87)
- Metro and Babel (the default React Native toolchain)
- **Yarn 2 or later.** The package fixes a bug in `@rn-dev-inspector/rn-compat`
  using Yarn's `patch:` protocol, which npm and pnpm do not support.
- VS Code, plus the [Claude Code extension](https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code)
  for the Claude handoff

## Installation

```sh
yarn add --dev react-native-code-portal
```

### 1. Babel

Add the plugin to development builds so each JSX element includes its source
location.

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

Keep `injectTestId` set to `false`. Fabric never flattens a `View` with a
`testID`, so injecting test IDs can turn layout-only views into real views that
intercept taps meant for their siblings.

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

Wrap the registered root in `index.js`. You don't need to change any screen or
navigation code.

```js
// index.js
import {AppRegistry} from 'react-native';
import App from './App';
import {name as appName} from './app.json';

// Metro removes __DEV__ branches from release bundles, so Code Portal is not
// included
const Root = __DEV__ ? require('react-native-code-portal').withCodePortal(App) : App;

AppRegistry.registerComponent(appName, () => Root);
```

After setup, restart Metro with `--reset-cache` so the Babel plugin transforms
every file again.

### 4. VS Code extension (for Claude Code)

The Claude Code handoff uses a small companion VS Code extension in
[`vscode-extension`](vscode-extension):

```sh
cd vscode-extension
npx --yes @vscode/vsce package --out code-portal.vsix
code --install-extension code-portal.vsix
```

The extension polls Metro at `http://127.0.0.1:8081`. If Metro runs elsewhere,
update **Code Portal: Metro Url** in VS Code settings. **Code Portal: Handoff
Mode** controls how the source line reaches Claude: `selection` (the default),
`chat`, or `both`. See the [extension's README](vscode-extension/README.md)
for details.

## Usage

1. Open the dev menu and choose **Toggle Code Portal**.
2. Tap any view to highlight it and see its name and source in the toolbar.
3. Press `</>` to open the line in VS Code, or press the Claude button to send
   it to Claude Code.
4. If the component is reused, press the arrow button (**Go to usage**) to open
   the line that renders it. Tap the path to expand the source tree.
5. Drag the toolbar by its grip, or press `⊘` to stop capturing.

The selection goes to the VS Code window with the Metro project open.

## Example app

The [`example`](example) directory contains a React Native 0.87 app configured
to use this repository's source. The repository includes its own Yarn version
(`.yarn/releases/yarn-3.6.4.cjs`), so `yarn` commands here use that version.

```sh
yarn install
cd example
yarn start            # Metro
yarn android          # or: cd ios && pod install && cd .. && yarn ios
```

Open the **repository root** in VS Code. The example points Metro and Babel at
the repo root, so source paths look like `example/src/App.tsx`. Yarn can't link
a workspace root into one of its own workspaces, so the example loads the
library through relative paths instead of its package name. The config files
mark the two lines that differ from a typical installed app.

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
(MIT; see [`LICENSE.third-party`](LICENSE.third-party)). The toolbar uses a
rasterized Claude mark from the
[Claude Platform docs](https://platform.claude.com/docs/en/manage-claude/oauth-apps/linked-billing/link-button).

## License

[MIT](LICENSE)
