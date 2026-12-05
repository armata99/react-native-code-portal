import React, {type ComponentType} from 'react';
import {Inspector} from './Inspector';

/**
 * wraps the app root with the source picker. index.js applies it in development builds only
 */
export function withCodePortal<P extends object>(App: ComponentType<P>): ComponentType<P> {
  function CodePortalRoot(props: P) {
    return React.createElement(Inspector, null, React.createElement(App, props));
  }

  CodePortalRoot.displayName = `withCodePortal(${App.displayName || App.name || 'Root'})`;
  return CodePortalRoot;
}
