/**
 * cag-polaroid.js: full-screen viewer for polaroids rendered by the
 * cag/polaroid shortcode. Loaded only on pages that use the shortcode.
 *
 * The photo in each print is a link to a larger copy, so the print can be
 * reached and opened with the keyboard, and works without this script. A
 * plain activation of that link opens a modal <dialog> instead: with
 * showModal() the browser keeps focus inside it, makes the page behind inert
 * and closes it on Escape. Focus starts on the close button and goes back to
 * the photo link afterwards.
 *
 * The print is cloned rather than re-created, so the frame proportions,
 * caption and styling stay identical to the one in the page; only the tilt is
 * straightened, the size is driven off the viewport and the photo is swapped
 * for the larger source.
 *
 * All user-facing strings come from data attributes set by the shortcode, so
 * the script stays language agnostic and needs no per-locale build.
 */
(function () {
  'use strict';

  // Without <dialog> support the link simply opens the larger image.
  if (typeof HTMLDialogElement !== 'function') return;

  var SELECTOR = '[data-cag-polaroid]';

  var dialog   = null;
  var stage    = null;   // holds the cloned print
  var closeBtn = null;
  var trigger  = null;   // link that opened the viewer

  function toSafeImageUrl(value) {
    if (!value) return null;
    try {
      var url = new URL(value, window.location.href);
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
    } catch (e) {
      return null;
    }
    return null;
  }

  function ensureViewer() {
    if (dialog) return;

    dialog = document.createElement('dialog');
    dialog.id = 'cag-polaroid-lb';
    // Tailwind classes; each string must appear whole in this file. `flex` is
    // set for [open] only: on the closed dialog it would beat display: none.
    dialog.className = 'group/lb fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-black/82 backdrop:backdrop-blur-[6px] open:flex open:items-center open:justify-center motion-safe:open:animate-cag-fade-in motion-safe:open:backdrop:animate-cag-fade-in [&_.cag-polaroid-print]:select-none [&_.cag-polaroid-print_img]:pointer-events-none [&_.cag-polaroid-print_img]:[-webkit-user-drag:none]';

    closeBtn = document.createElement('button');
    closeBtn.id = 'cag-polaroid-lb-close';
    closeBtn.className = 'fixed top-4 right-4 z-[1061] flex size-11 cursor-pointer items-center justify-center rounded-full border-none bg-white/12 text-white backdrop-blur-[4px] transition-[background,transform] duration-200 ease-brand hover:scale-110 hover:bg-white/24 [&_svg]:size-5';
    closeBtn.type = 'button';
    closeBtn.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="2.5" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    closeBtn.addEventListener('click', function () { dialog.close(); });

    stage = document.createElement('div');
    stage.id = 'cag-polaroid-lb-stage';
    stage.className = 'relative z-[1] motion-safe:group-open/lb:animate-cag-zoom-in';

    dialog.appendChild(closeBtn);
    dialog.appendChild(stage);
    document.body.appendChild(dialog);

    // The dialog covers the viewport; a click on it rather than on the print
    // is a click beside the photo.
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', onClose);
  }

  function open(figure, link) {
    ensureViewer();
    dialog.setAttribute('aria-label', figure.getAttribute('data-cag-polaroid-label') || 'Photo viewer');
    closeBtn.setAttribute('aria-label', figure.getAttribute('data-cag-polaroid-close') || 'Close');

    var clone = figure.cloneNode(true);
    ['data-cag-polaroid', 'data-cag-polaroid-label', 'data-cag-polaroid-close'
    ].forEach(function (attr) { clone.removeAttribute(attr); });

    // Inside the viewer the photo is just a photo: unwrap the link, which also
    // drops its "open full size" hint and the overlay that made it clickable.
    var img = clone.querySelector('img');
    var cloneLink = clone.querySelector('a');
    if (img && cloneLink) cloneLink.parentNode.replaceChild(img, cloneLink);

    // Inline styles win over the utility classes carried over by the clone.
    clone.style.width = 'min(92vw, calc((100dvh - 3.5rem) * 88 / 107))';
    clone.style.rotate = '0deg';

    var full = toSafeImageUrl(link.getAttribute('href'));
    if (img && full) {
      img.removeAttribute('srcset');
      img.removeAttribute('loading');
      img.removeAttribute('width');
      img.removeAttribute('height');
      img.src = full;
    }

    stage.textContent = '';
    stage.appendChild(clone);

    trigger = link;
    document.body.classList.add('overflow-hidden');
    dialog.showModal();
    closeBtn.focus();
  }

  function onClose() {
    document.body.classList.remove('overflow-hidden');
    stage.textContent = '';
    if (trigger) trigger.focus();
    trigger = null;
  }

  function onClick(e) {
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    var link = e.target.closest ? e.target.closest('a.cag-polaroid-link') : null;
    if (!link) return;
    var figure = link.closest(SELECTOR);
    if (!figure) return;

    e.preventDefault();
    open(figure, link);
  }

  document.addEventListener('click', onClick);
})();
