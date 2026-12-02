/* OS-adaptive window controls of the desktop app:
   - macOS (or Left override): macOS traffic lights (close, minimize, maximize) on the left.
   - Windows/Linux (or Right override): native Windows caption buttons (minimize, maximize, close) on the top-right.
   Rendered only inside the desktop app (util/desktop.js); null in a browser. */
import { html, useState, useEffect } from '../util/preact.js';
import {
  isDesktop, minimizeWindow, toggleZoom, closeWindow,
  toggleSidebar, sidebarState, onSidebarChange,
  getWindowControlsSide, resolvedWindowControls, onWindowControlsSideChange,
} from '../util/desktop.js';

const MAC_GLYPHS = {
  close: html`<path d="M2.8 2.8l4.4 4.4M7.2 2.8L2.8 7.2" stroke-width="1.3" stroke-linecap="round" />`,
  min: html`<path d="M2.4 5h5.2" stroke-width="1.3" stroke-linecap="round" />`,
  zoom: html`<path d="M2.6 7.4V2.6h4.8z M7.4 2.6v4.8H2.6z" stroke="none" fill="currentColor" />`,
};
const WIN_GLYPHS = {
  min: html`<path d="M2 6h8" stroke-width="1.2" stroke-linecap="round" />`,
  zoom: html`<rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1" stroke-width="1.2" />`,
  close: html`<path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke-width="1.25" stroke-linecap="round" />`,
};
const MAC_LIGHTS = [['close', 'Close window', closeWindow], ['min', 'Minimize', minimizeWindow], ['zoom', 'Maximize / fullscreen', toggleZoom]];
const WIN_BUTTONS = [['min', 'Minimize', minimizeWindow], ['zoom', 'Maximize / restore', toggleZoom], ['close', 'Close window', closeWindow]];

/** where: 'side' | 'head' | 'end' (a class for the CSS placement rules). */
export function TrafficLights({ where }) {
  const [mode, setMode] = useState(getWindowControlsSide);
  useEffect(() => onWindowControlsSideChange(setMode), []);
  if (!isDesktop()) return null;
  const { style } = resolvedWindowControls(mode);
  if (style === 'windows') {
    return html`<div class=${'tl-group tl-win tl-in-' + where} role="group" aria-label="Window">
      ${WIN_BUTTONS.map(([kind, label, action]) => html`<button key=${kind} type="button" class=${'win-btn win-' + kind} aria-label=${label} title=${label} onClick=${action}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false" fill="none" stroke="currentColor">${WIN_GLYPHS[kind]}</svg></button>`)}
    </div>`;
  }
  return html`<div class=${'tl-group tl-in-' + where} role="group" aria-label="Window">
    ${MAC_LIGHTS.map(([kind, label, action]) => html`<button key=${kind} type="button" class=${'tl tl-' + kind} aria-label=${label} title=${label} onClick=${action}>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false" fill="none" stroke="currentColor">${MAC_GLYPHS[kind]}</svg></button>`)}
  </div>`;
}

export function SidebarToggle({ where }) {
  const [state, setState] = useState(sidebarState());
  useEffect(() => onSidebarChange(setState), []);
  if (!isDesktop()) return null;
  const label = state === 'collapsed' ? 'Show the sidebar' : 'Hide the sidebar';
  return html`<button type="button" class=${'tl-toggle tl-toggle-' + where} aria-label=${label} title=${label + ' (Ctrl+Alt+S)'} aria-pressed=${String(state === 'open')}
    aria-controls="shell-sidebar" aria-keyshortcuts="Control+Alt+S" onClick=${toggleSidebar}>
    <svg class="sh-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round">
      <rect x="1.5" y="2.5" width="13" height="11" rx="2.5" /><path d="M6 2.5v11" /></svg></button>`;
}
