// Shared by the server (first render) and the browser (search, filters, live updates).
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const uzs = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0') + "\u00a0so'm"
const usd = (n) => n + '\u00a0$'

export function priceHtml(p) {
  if (!p) return '<span class="ask">Narxini so&#39;rang</span>'
  const parts = []
  if (p.uzs) parts.push([uzs(p.uzs), p.oldUzs && uzs(p.oldUzs)])
  if (p.usd) parts.push([usd(p.usd), p.oldUsd && usd(p.oldUsd)])
  return parts
    .map(([now, old], i) => `<span class="${i ? 'alt' : 'now'}">${esc(now)}${!i && p.from ? ' dan' : ''}</span>${old ? `<s>${esc(old)}</s>` : ''}`)
    .join(' ')
}

export const card = (p, eager) => `<a class="card" href="/mahsulot/${p.id}">
  <div class="card-photo"><img src="/img/${p.photo}.jpg" alt="${esc(p.name)}" width="400" height="400" ${eager ? '' : 'loading="lazy" '}decoding="async"></div>
  <div class="card-body">
    <div><span class="kicker">${esc(p.label)}</span><h3>${esc(p.name)}</h3>${p.tagline ? `<p class="sub">${esc(p.tagline)}</p>` : ''}</div>
    <p class="price">${priceHtml(p.price)}</p>
  </div>
</a>`

const CYR = {
  а: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', қ: 'q',
  л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ў: 'o', ф: 'f', х: 'x', ҳ: 'h', ц: 's',
  ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
}
/** Script-independent form, so "сочлар" and "sochlar" find the same products. */
export const fold = (s) =>
  s.toLowerCase().normalize('NFD').replace(/(?<=[a-z])[\u0300-\u036f]/g, '').normalize('NFC')
    .replace(/[а-яёғқўҳ]/g, (c) => CYR[c] ?? c).replace(/[‘’ʻʼ`´']/g, '').replace(/\s+/g, ' ').trim()

export function filter(items, { c = '', q = '' }) {
  const terms = fold(q).split(' ').filter(Boolean)
  const hits = items.filter((p) => (!c || p.category === c) && terms.every((t) => p.search.includes(t)))
  if (!terms.length) return hits
  const inName = (p) => (terms.every((t) => fold(p.name).includes(t)) ? 0 : 1)
  return hits.sort((a, b) => inName(a) - inName(b)) // stable: newest first within each group
}
