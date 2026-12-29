// Writes the whole site as plain files to dist/, for static hosting.
import fs from 'node:fs/promises'
import path from 'node:path'
import config from './config.js'
import { state, load, IMG_DIR } from './sync.js'
import { homePage, productPage, notFoundPage, searchable, robots, sitemap, CSP } from './views.js'

const base = config.siteUrl
if (!base) throw new Error('Set SITE_URL, e.g. SITE_URL=https://example.uz npm run build')
await load()
if (!state.products.length) throw new Error('No products: refusing to build an empty shop')

const dist = path.join(config.publicDir, '..', 'dist')
const list = state.products.map(searchable)
const write = (f, body) => fs.writeFile(path.join(dist, f), body)

await fs.rm(dist, { recursive: true, force: true })
await fs.cp(config.publicDir, dist, { recursive: true })
for (const d of ['img', 'mahsulot']) await fs.mkdir(path.join(dist, d))
await write('index.html', homePage({ base, all: list, hits: list, c: '', q: '', n: 24 }))
await write('404.html', notFoundPage(base))
await write('products.json', JSON.stringify(list))
await write('robots.txt', robots(base))
await write('sitemap.xml', sitemap(base, list))
await write('_headers', `/*\n  Content-Security-Policy: ${CSP}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n`)
for (const p of state.products) {
  const related = list.filter((x) => x.category === p.category && x.id !== p.id).slice(0, 4)
  await write(`mahsulot/${p.id}.html`, productPage({ base, p, related }))
}
for (const id of new Set(state.products.flatMap((p) => p.photos))) await fs.copyFile(path.join(IMG_DIR, `${id}.jpg`), path.join(dist, 'img', `${id}.jpg`))
console.log(`dist/: ${list.length} products for ${base}`)
