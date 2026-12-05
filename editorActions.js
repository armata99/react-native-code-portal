import {Alert, NativeModules} from 'react-native';
import {getLastLaunchFailureReason, launchEditor} from '@rn-dev-inspector/core';
import {CLAUDE_SEND_PATH, FOCUS_PATH} from './routes';

const ALERT_TITLE = 'Code Portal';

function alertError(error, fallback) {
  const message = error instanceof Error && error.message ? error.message : fallback;
  Alert.alert(ALERT_TITLE, message);
}

function getMetroOrigin() {
  let metroUrl;
  try {
    //RN 0.87 exposes SourceCode through a TurboModule, not NativeModules
    // eslint-disable-next-line @react-native/no-deep-imports -- no public API gives the dev server URL
    const getDevServer = require('react-native/Libraries/Core/Devtools/getDevServer').default;
    const devServer = getDevServer();
    if (devServer.bundleLoadedFromServer) {
      metroUrl = devServer.url;
    }
  } catch {
    //falls back to the bundle's script URL below
  }
  if (!metroUrl) {
    metroUrl = NativeModules?.SourceCode?.scriptURL?.match(/^https?:\/\/[^/]+/)?.[0];
  }
  return metroUrl?.replace(/\/+$/, '');
}

async function requestEditorFocus(origin) {
  const response = await fetch(`${origin}${FOCUS_PATH}`, {method: 'POST'});
  const contentType = response.headers.get('content-type') ?? '';
  if (response.ok && contentType.includes('application/json')) {
    return;
  }
  //an html reply is Metro's own 404 page: this Metro was started before Code Portal was set up
  const responseText = contentType.includes('text/html') ? '' : await response.text();
  throw new Error(responseText || 'Restart Metro to load Code Portal’s VS Code focus bridge.');
}

/**
 * opens a source location in the editor Metro is configured with, then asks the VS Code extension to
 * bring that window to the front
 */
export async function openInEditor(codeInfo) {
  const isOpened = await launchEditor({codeInfo});
  if (!isOpened) {
    //launchEditor already logged the full checklist; this is the short version
    Alert.alert(ALERT_TITLE, getLastLaunchFailureReason() ?? 'Could not open in editor');
    return;
  }
  const origin = getMetroOrigin();
  if (!origin) {
    return;
  }
  try {
    await requestEditorFocus(origin);
  } catch (error) {
    alertError(error, 'Could not focus the VS Code window.');
  }
}

/**
 * queues a source line on Metro for the VS Code extension to hand to Claude Code
 */
export async function sendToClaude(codeInfo) {
  try {
    const origin = getMetroOrigin();
    if (!origin) {
      throw new Error('Could not find the Metro server URL');
    }
    const response = await fetch(`${origin}${CLAUDE_SEND_PATH}`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({file: codeInfo.relativePath, line: codeInfo.lineNumber}),
    });
    if (!response.ok) {
      throw new Error(await response.text());
    }
  } catch (error) {
    alertError(error, 'Could not send selection to Claude Code.');
  }
}
