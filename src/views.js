import config from './config.js'
import { CATEGORIES } from './parse.js'
import { describe } from './describe.js'
import { card, esc, fold, priceHtml } from '../public/card.js'

const icon = {
  send: '<path d="M3 20V4l19 8-19 8Zm2-3 11.85-5L5 7v3.5l6 1.5-6 1.500V17Z"/>',
  search: '<path d="m19.600 21-6.300-6.300A6.096 6.096 0 0 1 9.500 16 6.500 6.500 0 1 1 16 9.500a6.096 6.096 0 0 1-1.300 3.800l6.300 6.300-1.400 1.400ZM9.500 14A4.500 4.500 0 1 0 9.500 5a4.500 4.500 0 0 0 0 9Z"/>',
  back: '<path d="m7.825 13 5.600 5.600L12 20l-8-8 8-8 1.425 1.400L7.825 11H20v2H7.825Z"/>',
}
const svg = (n) => `<svg class="i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${icon[n]}</svg>`

// Tab order on the page; CATEGORIES itself is ordered for matching.
const ORDER = ['vitamin', 'yuz', 'makiyaj', 'soch', 'koz', 'tish', 'tana', 'bolalar', 'moda', 'boshqa']
const LABEL = Object.fromEntries([...CATEGORIES, ['boshqa', 'Boshqa']].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0])))
export const slim = (p) => ({ id: p.id, name: p.name, tagline: p.tagline, category: p.category, label: LABEL[p.category], price: p.price, photo: p.photos[0] })
export const searchable = (p) => ({ ...slim(p), search: fold(`${p.name} ${p.tagline} ${LABEL[p.category]} ${p.text} ${p.ru || ''}`) })
export const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; base-uri 'none'; frame-ancestors 'none'"
export const robots = (base) => `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`
export const sitemap = (base, list) =>
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...list.map((p) => `/mahsulot/${p.id}`)].map((u) => `<url><loc>${base}${u}</loc></url>`).join('')}</urlset>`
const group = `https://t.me/${config.group}`

function layout({ title, description, image, url, base, body, script, home }) {
  const abs = (u) => esc(base + u)
  return `<!doctype html>
<html lang="uz">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${abs(url)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${abs(image)}">
<meta property="og:site_name" content="GlowUp Japan">
<link rel="icon" href="/mark.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;1,600&family=PT+Sans:wght@400;700&display=swap">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<div class="bar"><div class="wrap">
  Yaponiyadan 10–15 kunda yetkazib beramiz<span class="route"> · Yaponiya → Toshkent → Namangan → Chust</span>
</div></div>
<header><div class="wrap">
  <a class="brand" href="/"><img src="/mark.jpg" alt="" width="44" height="40"><span class="wordmark"><i>GlowUp</i><small>Japan</small></span></a>
  <nav aria-label="Asosiy navigatsiya">
    <a href="/#katalog"${home ? ' class="on"' : ''}>Katalog</a><a href="/#buyurtma-tartibi">Buyurtma tartibi</a><a href="${group}" target="_blank" rel="noopener">Telegram guruh</a>
  </nav>
  <a class="btn small" href="https://t.me/${config.orderUser}" target="_blank" rel="noopener">${svg('send')}Telegramda yozish</a>
</div></header>
${body}
<footer><div class="wrap">
  <img src="/logo.jpg" alt="GlowUp Japan logotipi" width="120" height="120" loading="lazy">
  <div><i class="foot-name">GlowUp Japan</i><p>Yaponiyadan original vitaminlar va kosmetika</p></div>
  <div class="foot-links"><a href="https://t.me/${config.orderUser}" target="_blank" rel="noopener">Buyurtma: @${config.orderUser}</a><a href="${group}" target="_blank" rel="noopener">Guruh: @${config.group}</a></div>
</div></footer>
${script ? `<script type="module" src="${script}"></script>` : ''}
</body></html>`
}

export function homePage({ base, all, hits, c, q, n }) {
  const counts = {}
  for (const p of all) counts[p.category] = (counts[p.category] || 0) + 1
  const href = (o) => {
    const s = new URLSearchParams(Object.entries({ c, q, ...o }).filter(([, v]) => v)).toString()
    return '/' + (s ? '?' + s : '') + '#katalog'
  }
  const tabs = [['', 'Barchasi'], ...Object.entries(LABEL).filter(([s]) => counts[s])]
  const hero = ['yuz', 'vitamin', 'makiyaj'].map((s) => all.find((p) => p.category === s)).filter(Boolean)
  return layout({
    base, home: true, url: c ? `/?c=${c}` : '/', image: '/logo.jpg', script: '/app.js',
    title: (c && LABEL[c] ? LABEL[c] + ' — ' : '') + 'GlowUp Japan | Yaponiyadan original vitaminlar va kosmetika',
    description: "Yaponiyadan original vitaminlar, teri parvarishi va kosmetika. 10–15 kunda yetkazib berish, buyurtma Telegram orqali.",
    body: `<main>
<section class="hero"><div class="wrap">
  <div>
    <span class="kicker">Yaponiyadan to&#39;g&#39;ridan-to&#39;g&#39;ri</span>
    <h1>Asl yapon vitaminlari va teri parvarishi vositalari</h1>
    <p>Sevimli mahsulotingizni tanlang va Telegram orqali yozing. Buyurtmangiz Yaponiyadan 10–15 kunda yetib keladi.</p>
    <a class="btn" href="#katalog">Katalogni ko&#39;rish</a>
  </div>
  <div class="hero-photos">${hero.map((p) => `<a href="/mahsulot/${p.id}"><img src="/img/${p.photo}.jpg" alt="${esc(p.name)}"></a>`).join('')}</div>
</div></section>
<section id="katalog" class="wrap catalog">
  <div class="cat-head"><h2>Mahsulotlar katalogi</h2><span id="count" aria-live="polite">${hits.length} ta mahsulot</span></div>
  <div class="filters">
    <div class="tabs" id="tabs">${tabs.map(([s, l]) => `<a href="${esc(href({ c: s }))}" data-c="${s}"${s === c ? ' aria-current="true"' : ''}>${esc(l)}</a>`).join('')}</div>
    <form id="search" role="search" action="/"><input type="hidden" name="c" value="${esc(c)}"${c ? '' : ' disabled'}>${svg('search')}<input type="search" name="q" value="${esc(q)}" aria-label="Mahsulot qidirish" placeholder="Mahsulot nomini yozing..." autocomplete="off"></form>
  </div>
  <div id="grid" class="grid">${hits.slice(0, n).map((p, i) => card(p, i < 4)).join('')}</div>
  <div id="empty" class="empty"${hits.length ? ' hidden' : ''}><h3>So&#39;rovingiz bo&#39;yicha mahsulot topilmadi</h3><p>Boshqa so&#39;zni sinab ko&#39;ring yoki barcha mahsulotlarni ko&#39;ring.</p><a class="btn ghost" id="reset" href="/#katalog">Barchasini ko&#39;rsatish</a></div>
  <div class="more"><a id="more" class="btn ghost" href="${esc(href({ n: n + 24 }))}"${hits.length > n ? '' : ' hidden'}>Yana ko&#39;rsatish</a></div>
</section>
<section id="buyurtma-tartibi" class="info"><div class="wrap">
  <div class="steps"><h2>Buyurtma berish tartibi</h2><ol>
    <li><b>Tanlang</b><p>Katalogdan kerakli mahsulotni oching, tavsifi va narxi bilan tanishing.</p></li>
    <li><b>Yozing</b><p>Tugmani bosing va Telegramda sotuvchiga xabar yuboring. Ro&#39;yxatdan o&#39;tish shart emas.</p></li>
    <li><b>Qabul qiling</b><p>Buyurtma 10–15 kunda yetib keladi: Yaponiya → Toshkent → Namangan → Chust.</p></li>
  </ol></div>
  <aside><h3>Savolingiz bormi?</h3><p>Telegramda yozing yoki yangi mahsulotlarni guruhda kuzatib boring.</p>
    <a class="btn" href="https://t.me/${config.orderUser}" target="_blank" rel="noopener">${svg('send')}@${config.orderUser} ga yozish</a>
    <a class="link" href="${group}" target="_blank" rel="noopener">Guruh: @${config.group}</a></aside>
</div></section>
</main>`,
  })
}

export function productPage({ base, p, related }) {
  const d = describe(p.text, p.titleLine)
  const ru = p.ru && describe(p.ru)
  const fromJapan = /япон|yapon|🇯🇵/iu.test(p.text)
  const msg = `Assalomu alaykum! "${p.name}" mahsulotiga buyurtma bermoqchi edim. ${group}/${p.id}`
  return layout({
    base, url: `/mahsulot/${p.id}`, image: `/img/${p.photos[0]}.jpg`, script: '/product.js',
    title: `${p.name} — GlowUp Japan`,
    description: (p.tagline || p.text.replace(/\s+/g, ' ')).slice(0, 155),
    body: `<main class="wrap product">
<a class="back" href="/#katalog">${svg('back')}Katalogga qaytish</a>
<div class="split">
  <div class="gallery">
    <div class="main-photo"><img id="photo" src="/img/${p.photos[0]}.jpg" alt="${esc(p.name)}"></div>
    ${p.photos.length > 1 ? `<div class="thumbs">${p.photos.map((id, i) => `<button type="button" data-src="/img/${id}.jpg" aria-label="${i + 1}-rasm" aria-pressed="${!i}"><img src="/img/${id}.jpg" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
  </div>
  <div class="detail">
    <div class="title"><a class="kicker" href="/?c=${p.category}#katalog">${esc(LABEL[p.category])}</a><h1>${esc(p.name)}</h1>${p.tagline ? `<p class="tagline">${esc(p.tagline)}</p>` : ''}
      <div class="price big">${priceHtml(p.price)}<span class="ship">${fromJapan ? 'Yaponiyadan ' : ''}10–15 kunda yetkazib berish</span></div></div>
    <div class="order"><a class="btn" href="https://t.me/${config.orderUser}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${svg('send')}Telegram orqali buyurtma berish</a>
      <p>Tugmani bosing, sotuvchiga tayyor xabar bilan Telegram ochiladi.</p></div>
    ${d.about ? `<section class="text"><h2>Mahsulot haqida</h2>${d.about}</section>` : ''}
    ${d.howto ? `<section class="text"><h2>Qo&#39;llash usuli</h2>${d.howto}</section>` : ''}
    ${ru ? `<details class="text" lang="ru"><summary>Описание на русском</summary>${ru.about}${ru.howto && `<h3>Способ применения</h3>${ru.howto}`}</details>` : ''}
    <p class="source"><a href="${group}/${p.id}" target="_blank" rel="noopener">Telegramdagi asl post</a> · ${esc((p.date || '').slice(0, 10).split('-').reverse().join('.'))}</p>
  </div>
</div>
${related.length ? `<section class="related"><h2>O&#39;xshash mahsulotlar</h2><div class="grid">${related.map((r) => card(r)).join('')}</div></section>` : ''}
</main>`,
  })
}

export const notFoundPage = (base) =>
  layout({ base, url: '/', image: '/logo.jpg', title: 'Sahifa topilmadi — GlowUp Japan', description: '', body: `<main class="wrap"><div class="empty"><h1>Mahsulot topilmadi</h1><p>Bu mahsulot sotuvdan olingan bo&#39;lishi mumkin.</p><a class="btn" href="/#katalog">Katalogga o&#39;tish</a></div></main>` })
