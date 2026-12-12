import $ from "jquery";
import {trackEvent} from "./analytics";
import {ExportSettings, ExportTarget, guessTarget} from "./export-target";
import {addToTotals, describeTotals, readTotals} from "./export-totals";

// After each export a small card thanks the user and links the import guide for
// the program they're probably using. Every third export it's a dialog instead,
// with their totals and a bigger ask for a donation.

const KOFI_URL = 'https://ko-fi.com/L4L212G6M7';
const KOFI = '<span class="export-popup__nowrap">Ko-fi</span>';
const COUNT_KEY = 'donatePromptCount';
const STOP_KEY = 'donatePromptStopped';
const EVERY = 3;

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

let popup: JQuery<HTMLElement> | null = null;

/** Take the popup away, e.g. because another export has started. */
export function closeExportPopup() {
  popup?.remove();
  popup = null;
  $(document).off('keydown.exportPopup');
}

const guideHtml = (settings: ExportSettings, target: ExportTarget | null) => {
  const allGuides = '<a class="export-popup__all-guides" href="guides.html" target="_blank" rel="noopener">';
  if (target) {
    return `<p><strong>${target.question}</strong> We have a guide on the best way to ${target.id === 'print' ? 'print' : 'import'} these files, so be sure to check it out.</p>
      <p class="export-popup__guides">
        <a class="button is-info export-popup__guide" href="${target.guide}" target="_blank" rel="noopener">${target.guideLabel}</a>
        ${allGuides}Using something else?</a>
      </p>`;
  }
  // Posters and contours are finished pieces, with no guide to importing them
  if (settings.kind === 'poster' || settings.kind === 'contours') return '';
  return `<p>We have guides on the best way to import these files into Unreal Engine, Blender, Godot, Unity and more.</p>
    <p class="export-popup__guides">${allGuides.replace('class="', 'class="button is-info ')}See the import guides</a></p>`;
};

const kofiHtml = `<a class="button export-popup__kofi" href="${KOFI_URL}" target="_blank" rel="noopener">
    <img src="https://storage.ko-fi.com/cdn/cup-border.png" alt="" width="22" height="22">
    <span>Support us on Ko-fi</span>
  </a>`;

const statsHtml = () => {
  const lines = describeTotals(readTotals());
  if (!lines.length) return '<p>We\'re glad you\'re enjoying the app.</p>';
  return `<p>We're glad you're enjoying the app. Did you know you've:</p>
    <ul class="export-popup__stats">${lines.map(line => `<li>${line}</li>`).join('')}</ul>`;
};

function showPopup(settings: ExportSettings, big: boolean, track = true) {
  closeExportPopup();
  const target = guessTarget(settings);
  const prefix = big ? 'donate-prompt' : 'export-popup';
  const send = (name: string) => { if (track) trackEvent(name); };

  const thanks = `
    <button class="delete export-popup__close" type="button" aria-label="Close"></button>
    <h2 id="exportPopupTitle" class="title ${big ? 'is-4' : 'is-5'}">Thanks for downloading!</h2>
    ${guideHtml(settings, target)}`;

  if (big) {
    popup = $(`<div class="modal is-active export-popup export-popup--big" role="dialog" aria-modal="true" aria-labelledby="exportPopupTitle">
      <div class="modal-background"></div>
      <div class="modal-card"><section class="modal-card-body">
        ${thanks}
        <hr>
        ${statsHtml()}
        <p>Please consider supporting us on ${KOFI}:</p>
        <div class="export-popup__actions">
          ${kofiHtml}
          <button class="button is-text export-popup__stop" type="button">Don't ask again</button>
        </div>
      </section></div>
    </div>`);
  } else {
    const donate = read(STOP_KEY) ? '' : `<p class="export-popup__donate">Loving the app? Support its development on ${KOFI}:</p>${kofiHtml}`;
    popup = $(`<aside class="export-popup export-popup--small" role="status" aria-labelledby="exportPopupTitle">${thanks}${donate}</aside>`);
  }

  const dismiss = () => {
    send(`${prefix}/dismiss`);
    closeExportPopup();
  };
  popup.find('.export-popup__close, .modal-background').on('click', dismiss);
  popup.find('.export-popup__guide').on('click', () => send(`export-popup/guide/${target?.id}`));
  popup.find('.export-popup__all-guides').on('click', () => send('export-popup/guide/all'));
  popup.find('.export-popup__kofi').on('click', () => {
    send(`${prefix}/kofi`);
    closeExportPopup();
  });
  popup.find('.export-popup__stop').on('click', () => {
    write(STOP_KEY, '1');
    send('donate-prompt/stop');
    closeExportPopup();
  });

  $('body').append(popup);
  send(`export-popup/show/${target?.id ?? 'no-guess'}`);
  if (big) {
    send('donate-prompt/show');
    $(document).on('keydown.exportPopup', (e) => {
      if (e.key === 'Escape') dismiss();
    });
    popup.find('.export-popup__kofi').trigger('focus');
  }
}

/** Call when an export has finished and downloaded. `pixels` counts heightmap pixels only. */
export function exportFinished(settings: ExportSettings, pixels = 0) {
  addToTotals({pixels});
  if (read(STOP_KEY)) {
    showPopup(settings, false);
    return;
  }
  const count = (parseInt(read(COUNT_KEY) || '0', 10) || 0) + 1;
  write(COUNT_KEY, String(count));
  showPopup(settings, count % EVERY === 0);
}

// Hidden shortcut for previewing the dialog: Ctrl+Shift+P. Ignores the opt-out and the counter, and isn't tracked.
$(document).on('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === 'p') {
    e.preventDefault();
    showPopup({kind: 'heightmap', format: 'png16', width: 1009, height: 1009}, true, false);
  }
});
