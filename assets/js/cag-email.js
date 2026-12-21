for (const button of document.querySelectorAll('[data-cag-email]')) {
  button.hidden = false
  button.addEventListener('click', () => {
    const link = document.createElement('a')
    const address = atob(button.dataset.cagEmail)
    link.href = 'mailto:' + address
    link.textContent = address
    button.replaceWith(...button.childNodes, ' ', link)
    link.focus()
  })
}
