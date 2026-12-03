/**
 * cag-gallery.js: full-screen viewer for the images of a cag/gallery.
 *
 * Every gallery image is a link to its full-size file (see cag/image), so the
 * gallery is reachable with the keyboard and still works without this script.
 * A plain activation of such a link opens a modal <dialog> instead: with
 * showModal() the browser keeps focus inside it, makes the page behind inert
 * and closes it on Escape. Ctrl/Cmd/Shift/middle clicks keep their usual
 * meaning and open the file.
 *
 *  - Arrow keys, the on-screen buttons and swipes move between images; Home
 *    and End jump to the first and the last one.
 *  - Only the current slide is exposed to assistive technology. A polite live
 *    region, which also describes the dialog, gives its position and alt text.
 *  - A slide loads its image when it is shown or next to the one shown, at a
 *    size picked for the screen from the thumbnail's candidates plus the
 *    full-size file.
 *  - Closing returns focus to the thumbnail of the image being viewed.
 *
 * The labels come from data attributes that cag/gallery fills from i18n/, so
 * one build serves every language.
 */
(function () {
  'use strict';

  // Without <dialog> support the links simply open the full-size image.
  if (typeof HTMLDialogElement !== 'function') return;

  var SWIPE_THRESHOLD   = 60;   // px of drag required to trigger a slide
  var ANIM_DURATION_MS  = 320;  // must match the track's duration-320 class below
  var BOUNCE_PX         = 38;   // how far the track overshoots on edge bounce
  var RUBBER_BAND_RATIO = 3;    // divides drag distance past an edge

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var dialog   = null;
  var track    = null;
  var count    = null;   // visible "3 / 11"
  var caption  = null;   // alt text, for screen readers only
  var btnClose = null;
  var btnPrev  = null;
  var btnNext  = null;

  var links     = [];    // thumbnail links of the open gallery
  var slides    = [];    // { el, img, link, thumb, loaded }
  var current   = 0;
  var animating = false;

  var dragging   = false;
  var dragStartX = 0;
  var dragDeltaX = 0;
  var downTarget = null;  // element under the pointer at pointerdown

  function svgIcon(path) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ' +
      'fill="none" stroke="currentColor" stroke-width="2.5" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      path + '</svg>';
  }

  // The viewer's Tailwind classes. Each string must appear whole in this file,
  // or Tailwind will not generate it.
  var CLASS_DIALOG = 'fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-black/82 backdrop:backdrop-blur-[6px] motion-safe:open:animate-cag-fade-in motion-safe:open:backdrop:animate-cag-fade-in';
  var CLASS_STATUS = 'fixed top-4 left-4 z-[1061] m-0 rounded-full bg-white/12 px-3 py-1.5 text-sm font-semibold tabular-nums text-white backdrop-blur-[4px]';
  var CLASS_CLOSE = 'fixed top-4 right-4 z-[1061] flex size-11 cursor-pointer items-center justify-center rounded-full border-none bg-white/12 text-white backdrop-blur-[4px] transition-[background,transform] duration-200 ease-brand hover:scale-110 hover:bg-white/24 [&_svg]:size-5';
  var CLASS_ARROW = 'fixed top-1/2 z-[1061] flex h-20 w-12 -translate-y-1/2 cursor-pointer items-center justify-center border-none bg-white/10 text-white backdrop-blur-[4px] transition-[background,opacity] duration-200 ease-brand hover:bg-white/22 max-[576px]:h-16 max-[576px]:w-9 [&_svg]:size-6 max-[576px]:[&_svg]:size-[1.1rem]';
  var CLASS_SLIDE = 'cag-lb-slide box-border flex shrink-0 basis-full items-center justify-center p-[3rem_5vw] max-[576px]:p-[4rem_2.5rem]';
  var CLASS_IMAGE = 'pointer-events-none max-h-full max-w-full rounded-md object-contain shadow-lb-slide select-none [-webkit-user-drag:none]';

  function makeButton(id, className, iconHTML, onClick) {
    var btn = document.createElement('button');
    btn.id = id;
    btn.className = className;
    btn.type = 'button';
    btn.innerHTML = iconHTML;
    btn.addEventListener('click', onClick);
    return btn;
  }

  function ensureDialog() {
    if (dialog) return;

    dialog = document.createElement('dialog');
    dialog.id = 'cag-lb';
    dialog.className = CLASS_DIALOG;
    dialog.setAttribute('aria-describedby', 'cag-lb-status');

    var status = document.createElement('p');
    status.id = 'cag-lb-status';
    status.className = CLASS_STATUS;
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');
    count = document.createElement('span');
    caption = document.createElement('span');
    caption.className = 'sr-only';
    status.appendChild(count);
    status.appendChild(caption);

    var viewport = document.createElement('div');
    viewport.id = 'cag-lb-viewport';
    viewport.className = 'fixed inset-0 touch-none overflow-hidden';
    track = document.createElement('div');
    track.id = 'cag-lb-track';
    track.className = 'flex size-full will-change-transform transition-transform duration-320 ease-[cubic-bezier(0.25,0.46,0.45,0.94)] motion-reduce:transition-none';
    viewport.appendChild(track);

    btnClose = makeButton('cag-lb-close', CLASS_CLOSE,
      svgIcon('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'),
      function () { dialog.close(); });
    btnPrev = makeButton('cag-lb-prev', CLASS_ARROW + ' left-0 rounded-r-md',
      svgIcon('<polyline points="15 18 9 12 15 6"/>'),
      function () { navigate(-1); });
    btnNext = makeButton('cag-lb-next', CLASS_ARROW + ' right-0 rounded-l-md',
      svgIcon('<polyline points="9 18 15 12 9 6"/>'),
      function () { navigate(1); });

    // DOM order is the Tab order inside the dialog.
    dialog.appendChild(status);
    dialog.appendChild(viewport);
    dialog.appendChild(btnClose);
    dialog.appendChild(btnPrev);
    dialog.appendChild(btnNext);
    document.body.appendChild(dialog);

    dialog.addEventListener('keydown', onKeyDown);
    dialog.addEventListener('close', onClose);

    viewport.addEventListener('pointerdown',   onPointerDown);
    viewport.addEventListener('pointermove',   onPointerMove);
    viewport.addEventListener('pointerup',     onPointerUp);
    viewport.addEventListener('pointercancel', onPointerUp);
  }

  function applyLabels(gallery) {
    var data = gallery.dataset;
    dialog.setAttribute('aria-label', data.cagGalleryLabel || 'Image viewer');
    btnClose.setAttribute('aria-label', data.cagGalleryClose || 'Close');
    btnPrev.setAttribute('aria-label', data.cagGalleryPrev || 'Previous image');
    btnNext.setAttribute('aria-label', data.cagGalleryNext || 'Next image');
  }

  /* ── Open / close ─────────────────────────────────────────────────────── */

  function open(gallery, index) {
    ensureDialog();
    applyLabels(gallery);

    links = Array.prototype.slice.call(gallery.querySelectorAll('a.cag-gallery-link'));
    track.textContent = '';
    slides = links.map(function (link) {
      var thumb = link.querySelector('img');
      var el = document.createElement('div');
      el.className = CLASS_SLIDE;
      var img = document.createElement('img');
      img.className = CLASS_IMAGE;
      img.alt = thumb ? thumb.alt : '';
      img.draggable = false;
      img.decoding = 'async';
      el.appendChild(img);
      track.appendChild(el);
      return { el: el, img: img, link: link, thumb: thumb, loaded: false };
    });
    current = index;

    document.body.classList.add('overflow-hidden');
    dialog.showModal();
    setTrackPosition(false);
    update();
    btnClose.focus();
  }

  function onClose() {
    document.body.classList.remove('overflow-hidden');
    var link = links[current];
    track.textContent = '';
    slides = [];
    links = [];
    if (link) link.focus();
  }

  /* ── Slides ───────────────────────────────────────────────────────────── */

  // Width the current slide gives its image, so `sizes` can be exact.
  function displayWidth(slide) {
    var style = window.getComputedStyle(slide.el);
    var boxWidth = slide.el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    var boxHeight = slide.el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    var width = parseFloat(slide.thumb.getAttribute('width'));
    var height = parseFloat(slide.thumb.getAttribute('height'));
    if (!(width > 0 && height > 0 && boxWidth > 0 && boxHeight > 0)) return 0;
    return Math.ceil(Math.min(boxWidth, width, boxHeight * width / height));
  }

  function load(slide) {
    if (slide.loaded) return;
    slide.loaded = true;

    var thumb = slide.thumb;
    var srcset = thumb && thumb.getAttribute('srcset');
    var fullWidth = thumb && thumb.getAttribute('width');
    var shown = srcset && fullWidth ? displayWidth(slide) : 0;
    if (shown) {
      slide.img.sizes = shown + 'px';
      slide.img.srcset = srcset + ', ' + slide.link.href + ' ' + fullWidth + 'w';
    }
    slide.img.src = slide.link.href;
  }

  function update() {
    slides.forEach(function (slide, i) {
      if (i === current) {
        slide.el.removeAttribute('aria-hidden');
      } else {
        slide.el.setAttribute('aria-hidden', 'true');
      }
      if (Math.abs(i - current) <= 1) load(slide);
    });

    var alt = slides[current].img.alt;
    count.textContent = (current + 1) + ' / ' + slides.length;
    caption.textContent = alt ? ': ' + alt : '';

    var focused = document.activeElement;
    setHidden(btnPrev, current === 0);
    setHidden(btnNext, current === slides.length - 1);
    // A button that just became unavailable cannot keep focus.
    if (focused && focused.disabled) {
      (!btnNext.disabled ? btnNext : !btnPrev.disabled ? btnPrev : btnClose).focus();
    }
  }

  function setHidden(btn, hide) {
    btn.classList.toggle('opacity-0', hide);
    btn.classList.toggle('pointer-events-none', hide);
    btn.disabled = hide;
    if (hide) {
      btn.setAttribute('aria-hidden', 'true');
    } else {
      btn.removeAttribute('aria-hidden');
    }
  }

  /* ── Navigation ───────────────────────────────────────────────────────── */

  function show(index) {
    if (animating || index === current) return;
    current = index;
    var animate = !reducedMotion.matches;
    setTrackPosition(animate);
    update();
    if (animate) {
      animating = true;
      setTimeout(function () { animating = false; }, ANIM_DURATION_MS);
    }
  }

  function navigate(delta) {
    if (animating) return;
    var next = current + delta;
    if (next < 0) {
      bounceTrack(+BOUNCE_PX);   // nudge right: there is nothing before the first
    } else if (next >= slides.length) {
      bounceTrack(-BOUNCE_PX);   // nudge left: there is nothing after the last
    } else {
      show(next);
    }
  }

  /** Set the track's translateX to show the current slide. */
  function setTrackPosition(animate) {
    track.style.transition = animate ? '' : 'none';
    track.style.transform = 'translateX(-' + (current * 100) + '%)';
    if (!animate) {
      // Commit the instant position before the CSS transition comes back.
      void track.offsetWidth;
      track.style.transition = '';
    }
  }

  /** Overshoot by `px` (positive = right) and spring back, at either end. */
  function bounceTrack(px) {
    if (animating || reducedMotion.matches) return;
    animating = true;

    var baseX = current * 100;
    track.style.transition = 'none';
    track.style.transform = 'translateX(calc(-' + baseX + '% + ' + px + 'px))';
    void track.offsetWidth;

    track.style.transition = 'transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
    track.style.transform = 'translateX(-' + baseX + '%)';

    setTimeout(function () {
      track.style.transition = '';
      animating = false;
    }, 550);
  }

  /* ── Keyboard (Escape is handled by the dialog itself) ────────────────── */

  function onKeyDown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    switch (e.key) {
      case 'ArrowLeft':  e.preventDefault(); navigate(-1); break;
      case 'ArrowRight': e.preventDefault(); navigate(1); break;
      case 'Home':       e.preventDefault(); show(0); break;
      case 'End':        e.preventDefault(); show(slides.length - 1); break;
    }
  }

  /* ── Pointer / touch drag ─────────────────────────────────────────────── */

  function onPointerDown(e) {
    if (animating || !e.isPrimary) return;
    dragging   = true;
    dragStartX = e.clientX;
    dragDeltaX = 0;
    downTarget = e.target;   // saved before pointer capture redirects events
    track.style.transition = 'none';
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e) {
    if (!dragging || !e.isPrimary) return;
    dragDeltaX = e.clientX - dragStartX;

    // Rubber-band resistance when dragging past the first or last image.
    var visualDelta = dragDeltaX;
    if ((current === 0 && dragDeltaX > 0) ||
        (current === slides.length - 1 && dragDeltaX < 0)) {
      visualDelta = dragDeltaX / RUBBER_BAND_RATIO;
    }

    track.style.transform =
      'translateX(calc(-' + (current * 100) + '% + ' + visualDelta + 'px))';
  }

  function onPointerUp(e) {
    if (!dragging || !e.isPrimary) return;
    dragging = false;
    track.style.transition = '';

    var wasDrag = Math.abs(dragDeltaX) > 5;

    if (dragDeltaX < -SWIPE_THRESHOLD && current < slides.length - 1) {
      show(current + 1);              // swiped left: next image
    } else if (dragDeltaX > SWIPE_THRESHOLD && current > 0) {
      show(current - 1);              // swiped right: previous image
    } else if (!wasDrag && downTarget && downTarget.classList.contains('cag-lb-slide')) {
      dialog.close();                 // a tap beside the image closes the viewer
    } else {
      track.style.transform = 'translateX(-' + (current * 100) + '%)';
    }

    dragDeltaX = 0;
    downTarget = null;
  }

  /* ── Opening from a thumbnail ─────────────────────────────────────────── */

  function onDocumentClick(e) {
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    var link = e.target.closest ? e.target.closest('a.cag-gallery-link') : null;
    if (!link) return;
    var gallery = link.closest('[data-cag-gallery]');
    if (!gallery) return;

    var index = Array.prototype.indexOf.call(gallery.querySelectorAll('a.cag-gallery-link'), link);
    if (index < 0) return;

    e.preventDefault();
    open(gallery, index);
  }

  document.addEventListener('click', onDocumentClick);
})();
