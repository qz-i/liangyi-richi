const paths = {
  diamond: '<rect x="8" y="5" width="8" height="14" rx="2"/><path d="M5 8v8M2 10v4M19 8v8M22 10v4M11 16h2"/>',
  tile: '<rect x="6.6" y="3" width="11.5" height="16" rx="2" transform="rotate(9 12.35 11)"/><path d="M5 7 3.6 17.2a2 2 0 0 0 1.7 2.2l8.4 1.3m-4.6-9.6h6m-3 0v-3m0 3v3"/>',
  online: '<path d="M8.3 16.7a3.7 3.7 0 0 1 7.4 0m-13.3.8a3.2 3.2 0 0 1 4.2-3m10.8 0a3.2 3.2 0 0 1 4.2 3"/><circle cx="12" cy="9.6" r="2.2"/><circle cx="5.6" cy="11.4" r="1.7"/><circle cx="18.4" cy="11.4" r="1.7"/>',
  screen: '<rect x="3" y="4.5" width="18" height="12" rx="1.7"/><path d="M8 20h8m-4-3.5V20m-4.4-9.5h3.1m-1.55-1.55v3.1m6.5-.65h.1m2-1.9h.1"/>',
  book: '<path d="M12 5.5c-2.5-1.9-6.1-2.5-9-1.2v13.1a9.9 9.9 0 0 1 9 1.4 9.9 9.9 0 0 1 9-1.4V4.3c-2.9-1.3-6.5-.7-9 1.2Zm0 0v13.3M6 8c1.1-.15 2.2 0 3.2.4M6 11.4c1.1-.15 2.2 0 3.2.4M18 8c-1.1-.15-2.2 0-3.2.4M18 11.4c-1.1-.15-2.2 0-3.2.4"/>',
  audio: '<path d="M3.5 10v4h3l4.5 3.6V6.4L6.5 10ZM14 9a4.3 4.3 0 0 1 0 6m2.7-8.7a8 8 0 0 1 0 11.4"/>',
  muted: '<path d="M3.5 10v4h3l4.5 3.6V6.4L6.5 10Zm11.2.1 4 4m0-4-4 4"/>',
  settings: '<path d="m10.3 3-.6 2.3-1.6.9L5.8 5.6 4.1 8.5l1.6 1.7v1.9l-1.6 1.7 1.7 2.9 2.3-.6 1.6.9.6 2.3h3.4l.6-2.3 1.6-.9 2.3.6 1.7-2.9-1.6-1.7v-1.9l1.6-1.7-1.7-2.9-2.3.6-1.6-.9-.6-2.3Z"/><circle cx="12" cy="11.2" r="2.7"/>',
  fullscreen: '<path d="M9 4.5H4.5V9m10.5-4.5h4.5V9m0 6v4.5H15m-10.5-4.5v4.5H9"/>',
  minimize: '<path d="M4.5 9H9V4.5m10.5 4.5H15V4.5m0 15V15h4.5m-15 0H9v4.5"/>',
  edit: '<path d="m6 14.8-1 4.1 4.2-1 9.3-9.4-3.2-3.2Zm7.8-8 3.2 3.2"/>',
  history: '<path d="M3.8 11.7a8.2 8.2 0 1 1 2.4 5.9M3.7 6.8v5h5m3.2-4v4.4l2.7 1.6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  resume: '<path d="M3.8 11.7a8.2 8.2 0 1 1 2.4 5.9M3.7 6.8v5h5m2.3-3 4.8 3-4.8 3z"/>',
  check: '<path d="m5 12 4.4 4.4L19 7"/>',
};

export function lobbyIcon(name) {
  return `<svg class="ly-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? ''}</svg>`;
}
