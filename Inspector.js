/**
 * development-only source picker: while capture is on, a tap highlights the view under it and the toolbar
 * shows where that view is written. adapted from React Native Dev Inspector (see LICENSE.third-party)
 */
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {DevSettings, I18nManager, StyleSheet, View} from 'react-native';
import {selectAtPoint} from './hierarchy';
import {Toolbar} from './Toolbar';

const EMPTY_SELECTION = {frame: null, hierarchy: [], selectedIndex: 0};

//dev menu items cannot be removed, so the item is added once and toggles whichever portal is mounted
let toggleFromDevMenu = null;
let isDevMenuItemAdded = false;

function addDevMenuItem() {
  if (isDevMenuItemAdded) {
    return;
  }
  isDevMenuItemAdded = true;
  try {
    DevSettings.addMenuItem('Toggle Code Portal', () => toggleFromDevMenu?.());
  } catch (error) {
    console.warn('Code Portal could not add its dev menu item.', error);
  }
}

function isInside(bounds, x, y) {
  return !!bounds && x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
}

//the frame is in physical coordinates, but rtl swaps left and right. a `direction: 'ltr'` layer is no way out:
//fabric lays an absolute subtree of the other direction out off screen
const PHYSICAL_LEFT = I18nManager.isRTL && I18nManager.getConstants().doLeftAndRightSwapInRTL ? 'right' : 'left';

function ElementBox({frame}) {
  return (
    <View
      pointerEvents="none"
      style={[styles.elementBox, {[PHYSICAL_LEFT]: frame.x, top: frame.y, width: frame.width, height: frame.height}]}
    />
  );
}

const styles = StyleSheet.create({
  fill: {flex: 1},
  touchLayer: {...StyleSheet.absoluteFillObject, zIndex: 999998},
  elementBox: {
    position: 'absolute',
    backgroundColor: 'rgba(100, 149, 237, 0.3)',
    borderWidth: 2,
    borderColor: 'rgba(100, 149, 237, 0.8)',
    zIndex: 999997,
  },
});

export function Inspector({children}) {
  const [isInspecting, setIsInspecting] = useState(false);
  const [selection, setSelection] = useState(EMPTY_SELECTION);
  //the toolbar's real on-screen bounds: touches there stay with the toolbar, everything else is captured
  const [toolbarBounds, setToolbarBounds] = useState(null);
  const contentViewRef = useRef(null);

  const toggle = useCallback(() => {
    setIsInspecting(wasInspecting => !wasInspecting);
    setSelection(EMPTY_SELECTION);
  }, []);

  const disable = useCallback(() => {
    setIsInspecting(false);
    setSelection(EMPTY_SELECTION);
  }, []);

  useEffect(() => {
    addDevMenuItem();
    toggleFromDevMenu = toggle;
    return () => {
      if (toggleFromDevMenu === toggle) {
        toggleFromDevMenu = null;
      }
    };
  }, [toggle]);

  const shouldCaptureTouch = useCallback(
    event => isInspecting && !isInside(toolbarBounds, event.nativeEvent.pageX, event.nativeEvent.pageY),
    [isInspecting, toolbarBounds],
  );

  const handleTouch = useCallback(event => {
    const {pageX, pageY} = event.nativeEvent;
    if (contentViewRef.current) {
      selectAtPoint(contentViewRef.current, pageX, pageY, setSelection);
    }
  }, []);

  const handleToolbarLayout = useCallback(event => {
    const {x, y, width, height} = event.nativeEvent.layout;
    setToolbarBounds({left: x, right: x + width, top: y, bottom: y + height});
  }, []);

  if (!__DEV__) {
    return children;
  }

  //touches are taken in the capture phase on this ancestor of all content: on RN 0.86+ Fabric hit-testing
  //sends a touch straight to the deepest content view, so the touch layer sibling alone would never see it
  return (
    <View style={styles.fill} onStartShouldSetResponderCapture={shouldCaptureTouch} onResponderGrant={handleTouch}>
      <View ref={contentViewRef} style={styles.fill} collapsable={false}>
        {children}
      </View>
      {isInspecting && (
        <>
          <View
            style={styles.touchLayer}
            onStartShouldSetResponder={shouldCaptureTouch}
            onResponderGrant={handleTouch}
            onResponderMove={handleTouch}
          />
          {selection.frame && <ElementBox frame={selection.frame} />}
          <Toolbar
            item={selection.hierarchy[selection.selectedIndex]}
            hasHierarchy={selection.hierarchy.length > 0}
            onDisable={disable}
            onLayout={handleToolbarLayout}
          />
        </>
      )}
    </View>
  );
}
