import {findNodeHandle} from 'react-native';
import {parseTestIdForSource} from '@rn-dev-inspector/core';

const MAX_ANCESTOR_WALK = 100;
const MAX_DEFINITION_VISITS = 300;
const MAX_UNSOURCED_ITEMS = 5;
const NATIVE_COMPONENT_NAMES = new Set(['View', 'Text', 'TouchableOpacity', 'ScrollView', 'Image', 'TextInput', 'Animated']);
//this module's own views (the touch-capturing wrapper, the toolbar) carry source metadata too
const INTERNAL_SOURCE_MARKER = 'code-portal/';

//react native has no public API for this lookup. withInspectorCompat in metro.config.js points this path at
//the implementation of the installed react native version
let getInspectorDataForViewAtPoint = null;
try {
  // eslint-disable-next-line @react-native/no-deep-imports -- see above
  const inspectorModule = require('react-native/src/private/devsupport/devmenu/elementinspector/getInspectorDataForViewAtPoint');
  getInspectorDataForViewAtPoint = inspectorModule.default ?? inspectorModule;
} catch (error) {
  console.warn('Code Portal could not load getInspectorDataForViewAtPoint, so taps select nothing.', error);
}

/**
 * parses a `Name@file:line:column` source string written by the babel plugin. sources inside Code Portal
 * are dropped, so they never show up as a tapped view's location
 */
function parseSource(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const source = parseTestIdForSource(value);
  return source && !source.relativePath.includes(INTERNAL_SOURCE_MARKER) ? source : null;
}

function sourceKey(name, source) {
  return `${name}:${source.relativePath}:${source.lineNumber}`;
}

export function isUserComponentName(name) {
  if (!name) {
    return false;
  }
  const firstChar = name.charAt(0);
  if (firstChar !== firstChar.toUpperCase()) {
    return false;
  }
  return !NATIVE_COMPONENT_NAMES.has(name) && !name.startsWith('RCT') && !name.startsWith('Animated(');
}

function getFiberComponentName(fiber) {
  const fiberType = fiber?.elementType ?? fiber?.type;
  if (typeof fiberType === 'function') {
    return fiberType.displayName || fiberType.name || null;
  }
  if (typeof fiberType === 'string') {
    return fiberType;
  }
  if (fiberType && typeof fiberType === 'object') {
    return fiberType.displayName || fiberType.render?.displayName || fiberType.render?.name || null;
  }
  return null;
}

function getFiberProps(fiber) {
  return fiber.memoizedProps ?? fiber.pendingProps;
}

/**
 * walks up from a fiber to the nearest user component carrying a source prop: the JSX element that created
 * this live instance
 */
function getComponentCallSite(fiber, name) {
  let current = fiber;
  for (let walked = 0; current && walked < MAX_ANCESTOR_WALK; walked++) {
    const fiberName = getFiberComponentName(current);
    const props = getFiberProps(current);
    if (props && isUserComponentName(fiberName)) {
      for (const candidate of [props.__callerSource, props.testID, props.dataInspectorSource]) {
        const source = parseSource(candidate);
        if (source && (!name || fiberName === name || source.componentName === name)) {
          return source;
        }
      }
    }
    current = current.return;
  }
  return null;
}

function findAncestorNamed(fiber, name) {
  let current = fiber;
  for (let walked = 0; current && walked < MAX_ANCESTOR_WALK; walked++) {
    if (getFiberComponentName(current) === name) {
      return current;
    }
    current = current.return;
  }
  return null;
}

/**
 * finds the first JSX element written inside the named component: where the component is implemented
 */
function getComponentDefinitionSource(fiber, name) {
  const componentFiber = findAncestorNamed(fiber, name);
  if (!componentFiber) {
    return null;
  }
  const pending = [componentFiber.child];
  let visited = 0;
  while (pending.length && visited < MAX_DEFINITION_VISITS) {
    const current = pending.shift();
    if (!current) {
      continue;
    }
    visited++;
    const source = parseSource(getFiberProps(current)?.dataInspectorSource);
    if (source) {
      return source;
    }
    //a child component's source prop is its call site in this component; its own implementation is skipped
    if (current.child && !isUserComponentName(getFiberComponentName(current))) {
      pending.push(current.child);
    }
    if (current.sibling) {
      pending.push(current.sibling);
    }
  }
  return null;
}

function describeHierarchyItem(hierarchyItem) {
  //an empty name falls back too
  const name = hierarchyItem.name || 'Unknown';
  const isUser = isUserComponentName(name);
  try {
    const data = hierarchyItem.getInspectorData(findNodeHandle);
    const testIdSource = parseSource(data.props?.testID);
    const dataSource = parseSource(data.props?.dataInspectorSource);
    //testID may have been set by the user for automation, in which case it won't parse. __callerSource and
    //dataInspectorSource are only ever written by the babel plugin, so they are reliable fallbacks
    const parsed = testIdSource ?? parseSource(data.props?.__callerSource) ?? dataSource;
    //the call site describes the JSX element that created this live instance, which is more useful than
    //the component's definition when it is reused
    const callSiteInfo = getComponentCallSite(data.fiber, isUser ? name : undefined);
    const definitionInfo = (isUser ? getComponentDefinitionSource(data.fiber, name) : null) ?? dataSource ?? parsed;
    return {name, isUser, testIdSource, parsed, definitionInfo, callSiteInfo};
  } catch {
    return {name, isUser, testIdSource: null, parsed: null, definitionInfo: null, callSiteInfo: null};
  }
}

/**
 * elements from CustomButton.tsx followed by elements from Screen.tsx mean CustomButton was used in Screen.tsx
 */
function findFileBoundaries(hierarchyData) {
  const boundaries = [];
  let lastFile = null;
  for (const item of hierarchyData) {
    const currentFile = item.parsed?.relativePath;
    if (currentFile && lastFile && currentFile !== lastFile) {
      boundaries.push({innerFile: lastFile, outerItem: item});
    }
    if (currentFile) {
      lastFile = currentFile;
    }
  }
  return boundaries;
}

/**
 * where a user component is used, from the most to the least reliable clue
 */
function findUserCallSite(item, hierarchyData, boundaries) {
  if (item.callSiteInfo) {
    return item.callSiteInfo;
  }
  //another item's fiber walk that found this component's call site
  const sharedCallSite = hierarchyData.find(other => other.isUser && other.callSiteInfo?.componentName === item.name);
  if (sharedCallSite) {
    return sharedCallSite.callSiteInfo;
  }
  const currentFile = item.parsed?.relativePath;
  if (!currentFile) {
    return null;
  }
  //a testID naming this component, written in another file
  const testIdCallSite = hierarchyData.find(
    other => other.testIdSource?.componentName === item.name && other.testIdSource.relativePath !== currentFile,
  );
  if (testIdCallSite) {
    return testIdCallSite.testIdSource;
  }
  //the file this component's file was entered from
  const boundary = boundaries.find(candidate => candidate.innerFile === currentFile);
  return boundary ? {...boundary.outerItem.parsed, componentName: item.name} : null;
}

/**
 * a native element inside another file: an entry for the component that file defines, at its call site
 */
function getBoundaryComponentEntry(item, boundaries) {
  const currentFile = item.parsed.relativePath;
  const boundary = boundaries.find(candidate => candidate.innerFile === currentFile);
  if (!boundary) {
    return null;
  }
  //CustomButton.tsx -> CustomButton
  const componentName = (currentFile.split('/').pop() ?? '').replace(/\.(tsx?|jsx?)$/, '');
  if (!isUserComponentName(componentName)) {
    return null;
  }
  return {name: componentName, codeInfo: {...boundary.outerItem.parsed, componentName}};
}

function listUnsourcedItems(viewHierarchy) {
  return viewHierarchy
    .slice(0, MAX_UNSOURCED_ITEMS)
    .map(item => item.name || 'Unknown')
    .filter(name => !name.startsWith('RCT'))
    .map(name => ({name, codeInfo: null}));
}

/**
 * turns the view hierarchy under a tap into toolbar entries: user components point at their own JSX, with
 * the place they are used as `callSiteInfo`; native elements point at where they are written
 */
export function buildHierarchy(viewData) {
  const viewHierarchy = viewData.hierarchy ?? [];
  const hierarchyData = viewHierarchy.map(describeHierarchyItem);
  const boundaries = findFileBoundaries(hierarchyData);
  const seenKeys = new Set();
  const items = [];
  const addOnce = (key, entry) => {
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      items.push(entry);
    }
  };

  for (const item of hierarchyData) {
    const userCallSite = item.isUser ? findUserCallSite(item, hierarchyData, boundaries) : null;
    if (userCallSite) {
      //the tapped element's own JSX stays the default; its usage in the parent file is a separate action
      const codeInfo = item.definitionInfo ?? item.parsed ?? userCallSite;
      addOnce(sourceKey(item.name, userCallSite), {name: item.name, codeInfo, callSiteInfo: userCallSite});
    } else if (item.parsed) {
      const boundaryEntry = getBoundaryComponentEntry(item, boundaries);
      if (boundaryEntry) {
        addOnce(sourceKey(boundaryEntry.name, boundaryEntry.codeInfo), boundaryEntry);
      }
      const codeInfo = item.definitionInfo ?? item.parsed;
      addOnce(sourceKey(item.name, item.parsed), {name: item.name, codeInfo, callSiteInfo: item.callSiteInfo});
    }
  }
  return items.length > 0 ? items : listUnsourcedItems(viewHierarchy);
}

function findLastIndex(items, predicate) {
  for (let i = items.length - 1; i >= 0; i--) {
    if (predicate(items[i])) {
      return i;
    }
  }
  return -1;
}

/**
 * the direct parent of the tapped element is usually the component meant. falls back to the deepest
 * sourced user component, then to the deepest sourced entry
 */
export function pickSelectedIndex(hierarchy) {
  const userIndex = findLastIndex(hierarchy, item => item.codeInfo && isUserComponentName(item.name));
  if (userIndex === -1) {
    const sourcedIndex = findLastIndex(hierarchy, item => item.codeInfo);
    return sourcedIndex === -1 ? hierarchy.length - 1 : sourcedIndex;
  }
  const parentIndex = hierarchy.length - 2;
  return parentIndex >= 0 && hierarchy[parentIndex].codeInfo ? parentIndex : userIndex;
}

/**
 * inspects the view under a point of `rootView` and reports the highlighted frame and toolbar entries
 */
export function selectAtPoint(rootView, x, y, onSelect) {
  if (!getInspectorDataForViewAtPoint) {
    return;
  }
  getInspectorDataForViewAtPoint(rootView, x, y, viewData => {
    const {frame} = viewData;
    if (frame) {
      const hierarchy = buildHierarchy(viewData);
      onSelect({
        frame: {x: frame.left, y: frame.top, width: frame.width, height: frame.height},
        hierarchy,
        selectedIndex: pickSelectedIndex(hierarchy),
      });
    }
    return true;
  });
}
