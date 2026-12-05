/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './src/App';
import { name as appName } from './app.json';

//metro folds __DEV__ away in release bundles, so Code Portal never reaches them
const Root = __DEV__
  ? require('react-native-code-portal').withCodePortal(App)
  : App;

AppRegistry.registerComponent(appName, () => Root);
