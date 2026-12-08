import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  I18nManager,
  Image,
  PanResponder,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {openInEditor, sendToClaude} from './editorActions';

const EDGE_GAP = 12;
const MAX_TOOLBAR_WIDTH = 350;
const DRAG_SLOP = 2;
//long component names wrap to a second line before they are cut off
const NAME_MAX_LINES = 2;
const ZERO_WIDTH_SPACE = '​';
//keeps the grip on screen when the toolbar is dragged to the bottom
const BOTTOM_RESERVE = 100;
const IS_RTL = I18nManager.isRTL;

function clamp(value, max) {
  return Math.max(0, Math.min(max, value));
}

function formatSource(codeInfo) {
  return codeInfo ? `${codeInfo.relativePath}:${codeInfo.lineNumber}` : '';
}

/**
 * lets a PascalCase name wrap between its words instead of mid-word
 */
function formatName(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, `$1${ZERO_WIDTH_SPACE}$2`);
}

function getPathText(item, hasHierarchy) {
  if (item?.codeInfo) {
    return formatSource(item.codeInfo);
  }
  return hasHierarchy ? 'No source location' : 'Select a view to find its code';
}

/**
 * drag state for the toolbar. the window size is read on every render, so a rotation re-clamps it
 */
function useDraggablePosition(maxX, maxY) {
  const [position, setPosition] = useState(() => ({x: EDGE_GAP, y: (StatusBar.currentHeight ?? 0) + EDGE_GAP}));
  const positionRef = useRef(position);
  const dragOrigin = useRef(position);
  const panHandlers = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > DRAG_SLOP || Math.abs(gesture.dy) > DRAG_SLOP,
        onPanResponderGrant: () => {
          dragOrigin.current = {x: clamp(positionRef.current.x, maxX), y: clamp(positionRef.current.y, maxY)};
        },
        onPanResponderMove: (_, gesture) => {
          //`left` is the right edge in an rtl app, so a rightward drag lowers it
          const horizontalDelta = IS_RTL ? -gesture.dx : gesture.dx;
          const next = {
            x: clamp(dragOrigin.current.x + horizontalDelta, maxX),
            y: clamp(dragOrigin.current.y + gesture.dy, maxY),
          };
          positionRef.current = next;
          setPosition(next);
        },
      }).panHandlers,
    [maxX, maxY],
  );
  return {left: clamp(position.x, maxX), top: clamp(position.y, maxY), panHandlers};
}

const FLOATING_SURFACE = {
  backgroundColor: 'rgba(24, 25, 28, 0.96)',
  elevation: 12,
  shadowColor: '#000',
  shadowOpacity: 0.25,
  shadowRadius: 7,
  shadowOffset: {width: 0, height: 3},
};

const styles = StyleSheet.create({
  toolbar: {position: 'absolute', zIndex: 999999},
  card: {
    ...FLOATING_SURFACE,
    minHeight: 50,
    padding: 6,
    borderRadius: 12,
    //the labels are English only
    direction: 'ltr',
  },
  topRow: {minHeight: 42, flexDirection: 'row', alignItems: 'center'},
  dragHandle: {width: 26, height: 42, alignItems: 'center', justifyContent: 'center'},
  dragHandleText: {color: '#b6b8bd', fontSize: 20},
  details: {flex: 1, minWidth: 0, marginHorizontal: 5},
  name: {color: '#fff', fontSize: 12.5, lineHeight: 16, fontWeight: '700', writingDirection: 'ltr', textAlign: 'left'},
  pathButton: {alignSelf: 'stretch'},
  path: {color: '#c8c9cc', fontSize: 12.5, lineHeight: 17, marginTop: 4, writingDirection: 'ltr', textAlign: 'left'},
  iconButton: {width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 8},
  stopButton: {backgroundColor: '#4b4d51', marginEnd: 5},
  openButton: {backgroundColor: '#0A84FF'},
  usageButton: {backgroundColor: '#5E5CE6', marginStart: 4},
  claudeButton: {backgroundColor: '#D97757', marginStart: 4},
  buttonIcon: {width: 18, height: 18},
  openGlyph: {color: '#fff', fontSize: 13, fontWeight: '700', fontFamily: 'monospace'},
  stopGlyph: {color: '#fff', fontSize: 18, fontWeight: '600'},
});

/**
 * compact, draggable toolbar: the selected view's name and source, plus capture, editor and Claude actions
 */
export function Toolbar({item, hasHierarchy, onDisable, onLayout}) {
  const [isFullPathShown, setIsFullPathShown] = useState(false);
  const {width: screenWidth, height: screenHeight} = useWindowDimensions();
  const toolbarWidth = Math.min(MAX_TOOLBAR_WIDTH, screenWidth - 2 * EDGE_GAP);
  const {left, top, panHandlers} = useDraggablePosition(screenWidth - toolbarWidth, screenHeight - BOTTOM_RESERVE);

  const source = formatSource(item?.codeInfo);
  const callSite = formatSource(item?.callSiteInfo);
  const hasCallSite = callSite !== '' && callSite !== source;

  useEffect(() => {
    setIsFullPathShown(false);
  }, [item?.name, source]);

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {/* onLayout covers the whole card, so capture leaves it to the toolbar */}
      <View pointerEvents="box-none" style={[styles.toolbar, {left, top, width: toolbarWidth}]} onLayout={onLayout}>
        <View style={styles.card}>
          <View style={styles.topRow}>
            <View {...panHandlers} style={styles.dragHandle} accessibilityLabel="Drag inspector">
              <Text style={styles.dragHandleText}>⠿</Text>
            </View>
            <View style={styles.details}>
              <Text style={styles.name} numberOfLines={NAME_MAX_LINES}>
                {item?.name ? formatName(item.name) : 'Tap a view'}
              </Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.8}
              accessibilityLabel="Disable capture"
              style={[styles.iconButton, styles.stopButton]}
              onPress={onDisable}>
              <Text style={styles.stopGlyph}>⊘</Text>
            </TouchableOpacity>
            {item?.codeInfo && (
              <>
                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityLabel="Go to code"
                  style={[styles.iconButton, styles.openButton]}
                  onPress={() => openInEditor(item.codeInfo)}>
                  <Text style={styles.openGlyph}>{'</>'}</Text>
                </TouchableOpacity>
                {hasCallSite && (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel="Go to usage"
                    accessibilityHint="Opens the line that renders this component"
                    style={[styles.iconButton, styles.usageButton]}
                    onPress={() => openInEditor(item.callSiteInfo)}>
                    <Image source={require('./assets/usage-arrow.png')} style={styles.buttonIcon} resizeMode="contain" />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityLabel="Send to Claude Code"
                  style={[styles.iconButton, styles.claudeButton]}
                  onPress={() => sendToClaude(item.codeInfo)}>
                  <Image source={require('./assets/claude-mark.png')} style={styles.buttonIcon} resizeMode="contain" />
                </TouchableOpacity>
              </>
            )}
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={isFullPathShown ? 'Show shortened file path' : 'Show full file path'}
            accessibilityHint="Tap to expand or collapse the file path"
            activeOpacity={0.8}
            style={styles.pathButton}
            onPress={() => setIsFullPathShown(isShown => !isShown)}>
            <Text
              style={styles.path}
              numberOfLines={isFullPathShown ? undefined : 1}
              ellipsizeMode={isFullPathShown ? undefined : 'head'}>
              {getPathText(item, hasHierarchy)}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
