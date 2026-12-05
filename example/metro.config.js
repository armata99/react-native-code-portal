const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

const libraryRoot = path.resolve(__dirname, '..');
//an app that installs the package requires 'react-native-code-portal/metro'. this example uses the
//repository's own copy: yarn cannot link a workspace root into one of its workspaces
const { withCodePortal, withInspectorCompat } = require(path.join(
  libraryRoot,
  'metro',
));

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  //the library is this repository's root, outside the example project
  watchFolders: [libraryRoot],
  resolver: {
    //react and react-native are the library's peers: they resolve from the example
    nodeModulesPaths: [path.resolve(__dirname, 'node_modules')],
    extraNodeModules: { 'react-native-code-portal': libraryRoot },
  },
};

//withInspectorCompat points the tap-to-fiber lookup at the installed React Native version
module.exports = withCodePortal(
  withInspectorCompat(mergeConfig(getDefaultConfig(__dirname), config)),
  {
    //opens files in the VS Code window showing this repository
    editor: `code "${libraryRoot}"`,
    cwd: libraryRoot,
  },
);
