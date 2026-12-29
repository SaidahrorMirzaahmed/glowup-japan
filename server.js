import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import config from './src/config.js'
import { state, load, startLoop, IMG_DIR } from './src/sync.js'
import { homePage, productPage, notFoundPage, searchable, robots, sitemap, CSP } from './src/views.js'
import { filter } from './public/card.js'

const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg' }

// Derived once per catalogue version, not per request.
let cache = { from: null }
function catalogue() {
  if (cache.from !== state.products) {
    const list = state.products.map(searchable)
    const json = JSON.stringify(list)
    cache = { from: state.products, list, gz: gzipSync(json), json, etag: `"${createHash('sha1').update(json).digest('hex').slice(0, 16)}"` }
  }
  return cache
}

function send(req, res, status, type, body, headers = {}) {
  const zip = body.length > 1000 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')
  res.writeHead(status, {
    'content-type': `${type}; charset=utf-8`, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin', vary: 'accept-encoding', ...(zip && { 'content-encoding': 'gzip' }), ...headers,
  })
  res.end(req.method === 'HEAD' ? undefined : zip ? gzipSync(body) : body)
}

function sendFile(req, res, file, maxAge) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(req, res, 404, 'text/plain', 'Not found')
    const etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`
    const h = { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': `public, max-age=${maxAge}`, etag, 'x-content-type-options': 'nosniff' }
    if (req.headers['if-none-match'] === etag) return res.writeHead(304, h).end()
    res.writeHead(200, { ...h, 'content-length': st.size })
    if (req.method === 'HEAD') return res.end()
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res)
  })
}

function handle(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, 'text/plain', 'Method not allowed')
  const url = new URL(req.url, 'http://x')
  const host = /^[\w.:-]+$/.test(req.headers.host || '') ? req.headers.host : 'localhost'
  const base = config.siteUrl || `http://${host}`
  const { list, json, gz, etag } = catalogue()
  let m

  if (url.pathname === '/') {
    const c = url.searchParams.get('c') || ''
    const q = (url.searchParams.get('q') || '').slice(0, 100)
    const n = Math.min(Math.max(parseInt(url.searchParams.get('n')) || 24, 24), 2000)
    return send(req, res, 200, 'text/html', homePage({ base, all: list, hits: filter(list, { c, q }), c, q, n }))
  }
  if ((m = url.pathname.match(/^\/mahsulot\/(\d{1,9})$/))) {
    const p = state.products.find((x) => x.id === Number(m[1]))
    if (!p) return send(req, res, 404, 'text/html', notFoundPage(base))
    const related = list.filter((x) => x.category === p.category && x.id !== p.id).slice(0, 4)
    return send(req, res, 200, 'text/html', productPage({ base, p, related }))
  }
  if ((m = url.pathname.match(/^\/img\/(\d{1,9})\.jpg$/))) return sendFile(req, res, path.join(IMG_DIR, `${m[1]}.jpg`), 86400)
  if ((m = url.pathname.match(/^\/([\w-]+\.(?:css|js|jpg))$/))) return sendFile(req, res, path.join(config.publicDir, m[1]), 300)
  if (url.pathname === '/products.json') {
    const h = { etag, 'cache-control': 'no-cache', 'content-type': 'application/json; charset=utf-8', vary: 'accept-encoding' }
    if (req.headers['if-none-match'] === etag) return res.writeHead(304, h).end()
    const zip = /\bgzip\b/.test(req.headers['accept-encoding'] || '')
    return res.writeHead(200, zip ? { ...h, 'content-encoding': 'gzip' } : h).end(req.method === 'HEAD' ? undefined : zip ? gz : json)
  }
  if (url.pathname === '/api/status') {
    const { lastCheck, lastChange, lastError } = state
    return send(req, res, 200, 'application/json', JSON.stringify({ products: list.length, newestPost: list[0]?.id ?? null, lastCheck, lastChange, lastError }), { 'cache-control': 'no-store' })
  }
  if (url.pathname === '/robots.txt') return send(req, res, 200, 'text/plain', robots(base))
  if (url.pathname === '/sitemap.xml')
    return send(req, res, 200, 'application/xml', sitemap(base, list))
  send(req, res, 404, 'text/html', notFoundPage(base))
}

await load()
http
  .createServer((req, res) => {
    try {
      handle(req, res)
    } catch (e) {
      console.error(e)
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  })
  .listen(config.port, () => console.log(`GlowUp Japan: http://localhost:${config.port} (${state.products.length} products)`))
startLoop()
