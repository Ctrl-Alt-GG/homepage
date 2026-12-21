import params from '@params'

const SELECTOR = '[data-cag-venue-map]'
const LOAD_TIMEOUT_MS = 15000

function hasWebGL2() {
  if (!('WebGL2RenderingContext' in window)) return false
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

function buildPopupNode(venue, entrance) {
  const box = document.createElement('div')
  box.className = 'text-xs leading-snug text-gray-900'
  const title = document.createElement('strong')
  title.className = 'block font-bold'
  title.textContent = venue
  box.append(title)
  if (entrance) {
    const note = document.createElement('span')
    note.className = 'mt-0.5 block text-gray-700'
    note.textContent = entrance
    box.append(note)
  }
  return box
}

async function createMap(element) {
  if (!hasWebGL2()) throw new Error('WebGL2 is not available in this browser')

  const maplibregl = await import(params.moduleUrl)

  const lng = Number.parseFloat(element.dataset.lng)
  const lat = Number.parseFloat(element.dataset.lat)
  const zoom = Number.parseFloat(element.dataset.zoom)

  const map = new maplibregl.Map({
    container: element,
    style: params.style,
    center: [lng, lat],
    zoom,
    locale: params.locale,
    attributionControl: { compact: true },
    cooperativeGestures: true,
    pitchWithRotate: false,
    dragRotate: false,
  })

  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
  const marker = new maplibregl.Marker({ color: params.markerColor }).setLngLat([lng, lat])
  if (element.dataset.venue) {
    const popup = new maplibregl.Popup({ offset: 28, closeButton: false, maxWidth: '220px' })
      .setDOMContent(buildPopupNode(element.dataset.venue, element.dataset.entrance))
    marker.setPopup(popup)
  }
  marker.addTo(map)

  const stopAttributionWatch = collapseAttribution(element.querySelector('.maplibregl-ctrl-attrib'))

  try {
    await whenLoaded(map, LOAD_TIMEOUT_MS)
  } catch (error) {
    stopAttributionWatch()
    map.remove()
    throw error
  }

  return map
}

// Rejects only on fatal top-level style failures (!event.sourceId) or timeout;
// individual transient tile/glyph errors are retried or tolerated by MapLibre.
function whenLoaded(map, timeout) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      settle()
      reject(new Error(`the map did not load within ${timeout} ms`))
    }, timeout)

    const onLoad = () => {
      settle()
      resolve()
    }

    const onError = (event) => {
      if (event.sourceId) return
      settle()
      reject(event.error ?? new Error('the map style failed to load'))
    }

    function settle() {
      clearTimeout(timer)
      map.off('load', onLoad)
      map.off('error', onError)
    }

    map.on('load', onLoad)
    map.on('error', onError)
  })
}

function collapseAttribution(attribution) {
  if (!attribution) return () => {}

  const observer = new MutationObserver(() => {
    if (!attribution.classList.contains('maplibregl-compact-show')) return
    observer.disconnect()
    attribution.classList.remove('maplibregl-compact-show')
  })

  observer.observe(attribution, { attributeFilter: ['class'] })
  return () => observer.disconnect()
}

function observe(element) {
  const start = () => {
    element.dataset.cagVenueMap = 'loading'
    createMap(element)
      .then(() => {
        element.dataset.cagVenueMap = 'ready'
      })
      .catch((error) => {
        element.dataset.cagVenueMap = 'failed'
        console.warn('cag-venue-map: showing the fallback instead of the map', error)
      })
  }

  if (!('IntersectionObserver' in window)) {
    start()
    return
  }

  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      start()
    },
    { rootMargin: '200px' },
  )
  observer.observe(element)
}

document.querySelectorAll(SELECTOR).forEach((element) => {
  if (element.dataset.cagVenueMap) return
  observe(element)
})
