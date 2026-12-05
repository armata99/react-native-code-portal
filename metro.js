const fs = require('fs');
const path = require('path');
const {withInspector} = require('@rn-dev-inspector/metro-plugin');
//patched (patches/): its shim dropped every caller, since it read `__callerSource` as JSON
const {withInspectorCompat} = require('@rn-dev-inspector/rn-compat');
const {CLAUDE_NEXT_PATH, CLAUDE_SEND_PATH, FOCUS_PATH} = require('./routes');

const MAX_BODY_SIZE = 8 * 1024;
//the VS Code extension polls every 750ms; a longer silence means no window shows this project
const EXTENSION_TIMEOUT_MS = 5000;
const JSON_HEADERS = {'Content-Type': 'application/json'};

//one Metro process serves one project, so the queue lives at module level
let pendingSelection = null;
let isFocusPending = false;
let extensionLastSeen = 0;

function isExtensionConnected() {
  return Date.now() - extensionLastSeen <= EXTENSION_TIMEOUT_MS;
}

function replyQueued(res) {
  res.writeHead(202, JSON_HEADERS).end('{"queued":true}');
}

function resolveRealPath(target) {
  try {
    return fs.realpathSync.native(target);
  } catch {
    return path.resolve(target);
  }
}

/**
 * every VS Code window with the extension polls Metro; only a window showing this project may take the queue
 */
function isProjectWindow(req, realProjectRoot) {
  const roots = new URL(req.url, 'http://localhost').searchParams.getAll('root');
  return roots.some(root => resolveRealPath(root) === realProjectRoot);
}

function isInsideProject(projectRoot, file) {
  const relative = path.relative(projectRoot, file);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function parseSelection(body, projectRoot) {
  let input;
  try {
    input = JSON.parse(body);
  } catch {
    return {error: 'Invalid JSON payload'};
  }
  if (typeof input?.file !== 'string' || !Number.isInteger(input.line) || input.line < 1) {
    return {error: 'Invalid source selection'};
  }
  const file = path.resolve(projectRoot, input.file);
  if (!isInsideProject(projectRoot, file)) {
    return {error: 'Source file is outside the project'};
  }
  return {selection: {file, line: input.line}};
}

function handleFocus(res) {
  if (!isExtensionConnected()) {
    res.writeHead(503).end('Open this project in VS Code with the Code Portal extension to focus the editor.');
    return;
  }
  isFocusPending = true;
  replyQueued(res);
}

function handleSend(req, res, projectRoot) {
  let body = '';
  req.on('data', chunk => {
    if (res.writableEnded) {
      return;
    }
    body += chunk;
    if (body.length > MAX_BODY_SIZE) {
      res.writeHead(413).end('Selection payload too large');
      req.destroy();
    }
  });
  req.on('end', () => {
    if (res.writableEnded) {
      return;
    }
    const {selection, error} = parseSelection(body, projectRoot);
    if (error) {
      res.writeHead(400).end(error);
      return;
    }
    if (!isExtensionConnected()) {
      res.writeHead(503).end('Open this project in VS Code with the Code Portal extension to connect Claude Code.');
      return;
    }
    pendingSelection = selection;
    replyQueued(res);
  });
}

function replyNext(res, reply) {
  res.writeHead(200, {...JSON_HEADERS, 'Cache-Control': 'no-store'}).end(JSON.stringify(reply));
}

function handleNext(req, res, realProjectRoot) {
  if (!isProjectWindow(req, realProjectRoot)) {
    replyNext(res, {selection: null, focus: false});
    return;
  }
  extensionLastSeen = Date.now();
  const reply = {selection: pendingSelection, focus: isFocusPending};
  pendingSelection = null;
  isFocusPending = false;
  replyNext(res, reply);
}

function withClaudeBridge(config, projectRoot) {
  const serverConfig = config.server ?? {};
  const existingEnhanceMiddleware = serverConfig.enhanceMiddleware;
  const realProjectRoot = resolveRealPath(projectRoot);

  return {
    ...config,
    server: {
      ...serverConfig,
      enhanceMiddleware(middleware, server) {
        const enhanced = existingEnhanceMiddleware ? existingEnhanceMiddleware(middleware, server) : middleware;

        return (req, res, next) => {
          const pathname = req.url?.split('?')[0];
          if (req.method === 'POST' && pathname === FOCUS_PATH) {
            handleFocus(res);
          } else if (req.method === 'POST' && pathname === CLAUDE_SEND_PATH) {
            handleSend(req, res, projectRoot);
          } else if (req.method === 'GET' && pathname === CLAUDE_NEXT_PATH) {
            handleNext(req, res, realProjectRoot);
          } else {
            enhanced(req, res, next);
          }
        };
      },
    },
  };
}

function withCodePortal(config, options = {}) {
  return withClaudeBridge(withInspector(config, options), options.cwd ?? process.cwd());
}

module.exports = {withCodePortal, withInspectorCompat};
