import { card, filter } from './card.js'

const $ = (id) => document.getElementById(id)
const [grid, count, empty, more, tabs, form] = ['grid', 'count', 'empty', 'more', 'tabs', 'search'].map($)
const input = form.elements.q
const hiddenC = form.elements.c
let items = null
const params = new URLSearchParams(location.search)
let c = params.get('c') || ''
// Static hosting serves the same page for every ?c= and ?q=
if (!input.value) input.value = params.get('q') || ''
let shown = Math.max(grid.children.length, 24)

function render() {
  if (!items) return
  const hits = filter(items, { c, q: input.value })
  // Only touch the DOM when the visible cards differ, so live updates never flicker.
  const html = hits.slice(0, shown).map((p) => card(p)).join('')
  if (grid.dataset.html !== html) grid.innerHTML = grid.dataset.html = html
  count.textContent = `${hits.length} ta mahsulot`
  empty.hidden = hits.length > 0
  more.hidden = hits.length <= shown
  for (const a of tabs.children) a.dataset.c === c ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')
}

function saveUrl(push) {
  const s = new URLSearchParams(Object.entries({ c, q: input.value.trim() }).filter(([, v]) => v)).toString()
  history[push ? 'pushState' : 'replaceState'](null, '', s ? `/?${s}` : '/')
  hiddenC.value = c
  hiddenC.disabled = !c
}

function setCategory(next) {
  c = next
  shown = 24
  saveUrl(true)
  render()
}

tabs.addEventListener('click', (e) => {
  const a = e.target.closest('a')
  if (!a || !items || e.metaKey || e.ctrlKey) return
  e.preventDefault()
  setCategory(a.dataset.c)
})
input.addEventListener('input', () => {
  shown = 24
  if (items) saveUrl(false)
  render()
})
form.addEventListener('submit', (e) => {
  if (items) e.preventDefault()
})
more.addEventListener('click', (e) => {
  if (!items) return
  e.preventDefault()
  shown += 24
  render()
})
$('reset').addEventListener('click', (e) => {
  if (!items) return
  e.preventDefault()
  input.value = ''
  setCategory('')
})
addEventListener('popstate', () => {
  const s = new URLSearchParams(location.search)
  c = s.get('c') || ''
  input.value = s.get('q') || ''
  render()
})

let etag = null
async function refresh() {
  try {
    const r = await fetch('/products.json')
    if (!r.ok || (etag && r.headers.get('etag') === etag)) return
    etag = r.headers.get('etag')
    const first = !items
    items = await r.json()
    if (!first || c || input.value) render()
  } catch {
    // Offline: the page keeps working with what it already has.
  }
}
refresh()
// New Telegram posts appear on open pages too.
setInterval(() => document.hidden || refresh(), 60000)
