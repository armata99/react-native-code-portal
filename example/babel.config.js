const path = require('path');

const libraryRoot = path.resolve(__dirname, '..');

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

//the library's own files sit in the parent folder. its views must not report themselves as a tapped
//view's source, so everything there except this example is left alone
const libraryFiles = new RegExp(
  `^${escapeRegExp(libraryRoot + path.sep)}(?!example${escapeRegExp(path.sep)})`,
);

module.exports = api => {
  const isRelease = api.env('production');
  const isTest = api.env('test');

  return {
    presets: ['module:@react-native/babel-preset'],
    plugins:
      isRelease || isTest
        ? []
        : [
            [
              //'react-native-code-portal/babel-plugin' in an app that installs the package
              path.join(libraryRoot, 'babel-plugin'),
              {
                //no testID: Fabric never flattens a View that has one, so layout-only views would
                //become real views and take their siblings' taps
                injectTestId: false,
                //source paths are relative to the repository, the folder VS Code opens
                cwd: libraryRoot,
                excludes: [libraryFiles],
              },
            ],
          ],
  };
};
