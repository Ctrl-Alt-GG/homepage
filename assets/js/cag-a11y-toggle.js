const root = document.documentElement
const announce = document.getElementById('cag-a11y-announce')
const contrast = document.getElementById('cag-contrast-toggle')
const theme = document.getElementById('cag-theme-toggle')
const sizeWrap = document.getElementById('cag-text-size')
const sizeToggle = document.getElementById('cag-text-size-toggle')
const sizeMenu = document.getElementById('cag-text-size-menu')
const schemes = ['auto', 'light', 'dark']
let scheme = root.dataset.colorScheme || 'auto'
let highContrast = root.dataset.theme === 'contrast'

function remember(key, value) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {}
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
  contrast?.setAttribute('aria-pressed', String(highContrast))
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
  if (highContrast) {
    highContrast = false
    remember('cag-theme', null)
  }
  scheme = schemes[(schemes.indexOf(scheme) + 1) % schemes.length]
  remember('cag-color-scheme', scheme === 'auto' ? null : scheme)
  applyTheme()
  say(theme.getAttribute('data-announce-' + scheme))
})

if (sizeWrap && sizeToggle && sizeMenu) {
  const sizes = sizeMenu.querySelectorAll('button[data-text-size]')
  const syncAnchor = () => {
    const rect = sizeToggle.getBoundingClientRect()
    const half = (sizeMenu.offsetWidth || 152) / 2
    const clamped = Math.min(Math.max(rect.left + rect.width / 2, half + 8), Math.max(half + 8, window.innerWidth - half - 8))
    sizeMenu.style.setProperty('--cag-popover-top', `${rect.bottom + 6}px`)
    sizeMenu.style.setProperty('--cag-popover-left', `${clamped}px`)
  }
  const applySize = (size) => {
    if (size === 'md') delete root.dataset.textSize
    else root.dataset.textSize = size
    for (const btn of sizes) btn.setAttribute('aria-pressed', String(btn.dataset.textSize === size))
    if (sizeMenu.matches(':popover-open')) syncAnchor()
  }
  sizeMenu.addEventListener('beforetoggle', (e) => { if (e.newState === 'open') syncAnchor() })
  window.addEventListener('resize', () => { if (sizeMenu.matches(':popover-open')) syncAnchor() })
  for (const btn of sizes) {
    btn.addEventListener('click', () => {
      applySize(btn.dataset.textSize)
      remember('cag-text-size', root.dataset.textSize)
    })
  }
  applySize(root.dataset.textSize || 'md')
}

applyTheme()
for (const control of [contrast, theme, sizeWrap]) {
  if (control) control.hidden = false
}
