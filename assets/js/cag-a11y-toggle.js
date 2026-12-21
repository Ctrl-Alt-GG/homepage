const root = document.documentElement
const announce = document.getElementById('cag-a11y-announce')
const contrast = document.getElementById('cag-contrast-toggle')
const theme = document.getElementById('cag-theme-toggle')
const sizeWrap = document.getElementById('cag-text-size')
const sizeToggle = document.getElementById('cag-text-size-toggle')
const sizeMenu = document.getElementById('cag-text-size-menu')
const mobileMenu = document.querySelector('.cag-mobile-menu')
const schemes = ['auto', 'light', 'dark']
let scheme = root.dataset.colorScheme || 'auto'
let highContrast = root.dataset.theme === 'contrast'

function remember(key, value) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    // Browsers can disallow local storage.
  }
}

function say(text) {
  if (announce && text) announce.textContent = text
}

function applyTheme() {
  if (scheme === 'auto') delete root.dataset.colorScheme
  else root.dataset.colorScheme = scheme
  if (highContrast) root.dataset.theme = 'contrast'
  else if (scheme === 'auto') delete root.dataset.theme
  else root.dataset.theme = scheme
  if (contrast) contrast.setAttribute('aria-pressed', String(highContrast))
  if (theme) {
    const label = theme.getAttribute('data-label-' + scheme) || ''
    theme.title = label
    theme.setAttribute('aria-label', label)
  }
}

contrast?.addEventListener('click', () => {
  highContrast = !highContrast
  remember('cag-theme', highContrast ? 'contrast' : null)
  applyTheme()
  say(highContrast ? contrast.dataset.announceOn : contrast.dataset.announceOff)
})

theme?.addEventListener('click', () => {
  scheme = schemes[(schemes.indexOf(scheme) + 1) % schemes.length]
  remember('cag-color-scheme', scheme === 'auto' ? null : scheme)
  applyTheme()
  say(theme.getAttribute('data-announce-' + scheme))
})

if (sizeWrap && sizeToggle && sizeMenu) {
  const sizes = sizeMenu.querySelectorAll('button[data-text-size]')
  const syncPopoverAnchor = () => {
    const rect = sizeToggle.getBoundingClientRect()
    const half = (sizeMenu.offsetWidth || 152) / 2
    const center = rect.left + rect.width / 2
    const clamped = Math.min(Math.max(center, half + 8), Math.max(half + 8, window.innerWidth - half - 8))
    sizeMenu.style.setProperty('--cag-popover-top', `${rect.bottom + 6}px`)
    sizeMenu.style.setProperty('--cag-popover-left', `${clamped}px`)
  }
  const applySize = (size) => {
    if (size === 'md') delete root.dataset.textSize
    else root.dataset.textSize = size
    for (const button of sizes) {
      button.setAttribute('aria-pressed', String(button.dataset.textSize === size))
    }
    if (sizeMenu.matches(':popover-open')) syncPopoverAnchor()
  }
  sizeMenu.addEventListener('beforetoggle', (event) => {
    if (event.newState === 'open') syncPopoverAnchor()
  })
  window.addEventListener('resize', () => {
    if (sizeMenu.matches(':popover-open')) syncPopoverAnchor()
  })
  for (const button of sizes) {
    button.addEventListener('click', () => {
      applySize(button.dataset.textSize)
      remember('cag-text-size', root.dataset.textSize)
    })
  }
  applySize(root.dataset.textSize || 'md')
}

applyTheme()
for (const control of [contrast, theme, sizeWrap]) {
  if (control) control.hidden = false
}

// Keep progressive-enhancement dismissal for the no-JS <details> mobile menu.
if (mobileMenu) {
  document.addEventListener('click', (event) => {
    if (mobileMenu.open && !mobileMenu.contains(event.target)) mobileMenu.open = false
  })
  mobileMenu.addEventListener('keydown', (event) => {
    if (mobileMenu.open && event.key === 'Escape') {
      mobileMenu.open = false
      mobileMenu.querySelector('summary')?.focus()
    }
  })
  mobileMenu.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !mobileMenu.contains(event.relatedTarget)) mobileMenu.open = false
  })
}
