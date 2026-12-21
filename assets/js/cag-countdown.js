const units = { days: 86400, hours: 3600, minutes: 60, seconds: 1 }

function start(clock) {
  const target = Date.parse(clock.dataset.countdownTarget)
  if (!Number.isFinite(target)) return
  const digits = clock.querySelector('[data-countdown-digits]')
  const date = clock.querySelector('[data-countdown-date]')
  const complete = clock.querySelector('[data-countdown-complete]')
  const fields = Object.entries(units).map(([name, seconds]) => ({
    seconds,
    value: clock.querySelector(`[data-countdown-value="${name}"]`),
    label: clock.querySelector(`[data-countdown-label="${name}"]`),
  }))

  // Recalculate from the deadline after background tabs and sleeping laptops resume.
  function tick() {
    const remaining = target - Date.now()
    if (remaining <= 0) {
      clock.dataset.cagCountdown = 'complete'
      digits.hidden = date.hidden = true
      complete.hidden = false
      return
    }
    let left = Math.ceil(remaining / 1000)
    for (const { seconds, value, label } of fields) {
      const count = Math.floor(left / seconds)
      left %= seconds
      value.textContent = String(count).padStart(2, '0')
      label.textContent = count === 1 ? label.dataset.singular : label.dataset.plural
    }
    clock.dataset.cagCountdown = 'running'
    date.classList.add('sr-only')
    digits.hidden = false
    setTimeout(tick, remaining % 1000 || 1000)
  }
  tick()
}

document.querySelectorAll('[data-cag-countdown]').forEach(start)
