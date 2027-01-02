import params from '@params';
import PhotoSwipeLightbox from 'photoswipe/lightbox';

// Each gallery has its own slide order. Links without dimensions open normally.
for (const gallery of document.querySelectorAll('[data-cag-gallery], [data-cag-polaroid]')) {
  const labels = gallery.dataset;
  const lightbox = new PhotoSwipeLightbox({
    gallery,
    children: 'a[data-pswp-width][data-pswp-height]',
    pswpModule: () => import(params.pswpUrl),
    mainClass: 'cag-contrast-keep text-white [&_button:focus-visible]:-outline-offset-4',
    bgOpacity: 1,
    closeTitle: labels.close,
    zoomTitle: labels.zoom,
    arrowPrevTitle: labels.prev,
    arrowNextTitle: labels.next,
    errorMsg: labels.error,
    loop: false,
    secondaryZoomLevel: ({ fit }) => Math.min(2, fit * 2.5),
  });

  lightbox.addFilter('domItemData', (slide, link) => {
    if (link.hasAttribute('data-responsive')) {
      const srcset = link.querySelector('img')?.srcset;
      if (srcset) slide.srcset = `${srcset}, ${slide.src} ${slide.width}w`;
    }
    return slide;
  });

  lightbox.on('uiRegister', () => {
    lightbox.pswp.ui.registerElement({
      name: 'cag-caption',
      order: 9,
      isButton: false,
      appendTo: 'root',
      className: 'pointer-events-none absolute inset-x-0 bottom-0 z-10 m-0 bg-black/80 p-3 text-center text-white empty:hidden',
      onInit(caption, pswp) {
        pswp.on('change', () => {
          const link = pswp.currSlide?.data?.element;
          caption.textContent =
            link?.closest('figure')?.querySelector('figcaption')?.textContent?.trim() ||
            link?.querySelector('img')?.title ||
            '';
        });
      },
    });
  });

  lightbox.on('firstUpdate', () => {
    const viewer = lightbox.pswp;
    viewer.element.setAttribute('aria-label', labels.label);
    viewer.element.setAttribute('aria-modal', 'true');
    for (const element of viewer.element.querySelectorAll('[aria-roledescription]')) {
      element.removeAttribute('aria-roledescription');
    }

    const status = document.createElement('span');
    status.id = 'cag-photo-status';
    status.className = 'sr-only';
    status.setAttribute('role', 'status');
    viewer.element.setAttribute('aria-describedby', status.id);
    viewer.element.append(status);

    viewer.on('change', () => {
      const alt = viewer.currSlide?.data?.alt || '';
      status.textContent = `${viewer.currIndex + 1} / ${viewer.getNumItems()}  ${alt}`;
    });

    viewer.on('keydown', ({ originalEvent: event }) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'Home' && event.key !== 'End') return;
      event.preventDefault();
      viewer.goTo(event.key === 'Home' ? 0 : viewer.getNumItems() - 1);
    });
  });

  lightbox.init();
}
