// Run before first paint. The controls read these values from the root element.
const root = document.documentElement
try {
  const scheme = localStorage.getItem('cag-color-scheme')
  if (scheme === 'light' || scheme === 'dark') {
    root.dataset.colorScheme = scheme
    root.dataset.theme = scheme
  }
  if (localStorage.getItem('cag-theme') === 'contrast') root.dataset.theme = 'contrast'
  const size = localStorage.getItem('cag-text-size')
  if (size === 'sm' || size === 'lg') root.dataset.textSize = size
} catch {
  // Storage may be disabled. The controls still work for this page.
}
