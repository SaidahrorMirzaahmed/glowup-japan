import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import config from './config.js'
import { fetchPost, pool } from './telegram.js'
import { buildProducts, isSeller } from './parse.js'

const POSTS = path.join(config.dataDir, 'posts.json')
export const IMG_DIR = path.join(config.dataDir, 'img')
// Gentle on purpose: Telegram starts leaving out sender names when asked too fast.
const CONCURRENCY = 4
const IMAGE_CONCURRENCY = 10
// Message numbers have holes (deleted or service messages), so look past the first missing one.
const LOOKAHEAD = 80
const DEEP_LOOKAHEAD = 500

export const state = { products: [], lastCheck: null, lastChange: null, lastError: null }
let posts = new Map()
const retry = new Set() // ids whose request failed
const tries = new Map() // id -> attempts to learn the sender's name
const MAX_UNRESOLVED_RETRIES = 60
// Telegram sometimes answers "not found", or leaves out the text, for a post that is still there.
// So a loss counts only when every check over this many minutes agrees.
const CONFIRM_MINUTES = 10
let cursor = 0
let tick = 0
let published = false

const readJson = async (f, fallback) => {
  try {
    return JSON.parse(await fs.readFile(f, 'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') return fallback
    throw e
  }
}
/** One post per line, without Telegram's expiring photo links, so the file changes only when a post does. */
async function savePosts() {
  const lines = [...posts.values()].sort((a, b) => a.id - b.id).map((p) => JSON.stringify({ ...p, photos: p.photos.map(({ url, ...x }) => x) }))
  await fs.writeFile(POSTS + '.tmp', `[\n${lines.join(',\n')}\n]\n`)
  await fs.rename(POSTS + '.tmp', POSTS)
}
const exists = (f) => fs.access(f).then(() => true, () => false)
const range = (a, n) => Array.from({ length: n }, (_, i) => a + i)
const maxId = () => Math.max(0, ...posts.keys())
const signature = (p) => JSON.stringify([p.text, p.author, p.photos.map((x) => [x.id, x.key])])

/** Members' messages never become products, so their words, names and photos are not kept. */
const withoutMembers = (p) => (isSeller(p) ? p : { id: p.id, date: p.date, author: null, ...(p.unresolved && { unresolved: true }), text: '', photos: [] })

/** A product goes live only once it has at least one saved photo. */
async function withSavedPhotos(products) {
  const have = new Set((await fs.readdir(IMG_DIR)).filter((f) => f.endsWith('.jpg')).map((f) => parseInt(f)))
  return products.map((p) => ({ ...p, photos: p.photos.filter((id) => have.has(id)) })).filter((p) => p.photos.length)
}

export async function load() {
  await fs.mkdir(IMG_DIR, { recursive: true })
  posts = new Map((await readJson(POSTS, [])).map((p) => [p.id, withoutMembers(p)]))
  // Requests that failed just before the last stop left holes; ask for the recent ones again.
  if (posts.size) for (const id of range(Math.max(1, maxId() - 100), 100)) if (!posts.has(id)) retry.add(id)
  state.products = await withSavedPhotos(buildProducts([...posts.values()]))
}

async function getAll(ids) {
  const found = []
  const missing = []
  const res = await pool(ids, CONCURRENCY, fetchPost)
  res.forEach(({ value, error }, i) => {
    if (error) return retry.add(ids[i])
    retry.delete(ids[i])
    value.missing ? missing.push(value.id) : found.push(value)
  })
  const failed = res.filter((r) => r.error)
  if (failed.length === ids.length && ids.length) throw failed[0].error
  return { found, missing }
}

/** True once a post has looked lost for long enough. Until then the known version stays. */
function confirmedLoss(old, now = Date.now()) {
  old.doubt ??= new Date(now).toISOString()
  return now - new Date(old.doubt) >= CONFIRM_MINUTES * 60000
}

/** Handle "not found" answers; returns how many posts were really deleted. */
export function drop(ids, now) {
  let n = 0
  for (const id of ids) {
    const old = posts.get(id)
    if (old && confirmedLoss(old, now)) n += posts.delete(id)
  }
  return n
}

export const known = (id) => posts.get(id)

export async function store(post, now) {
  const old = posts.get(post.id)
  if (post.unresolved && old && !old.unresolved) {
    const { unresolved, ...rest } = post
    post = { ...rest, author: old.author }
  }
  post = withoutMembers(post)
  const lost = old && old.author === post.author && ((old.text && !post.text) || post.photos.length < old.photos.length)
  if (lost && !confirmedLoss(old, now)) return false
  posts.set(post.id, post)
  if (old && signature(old) === signature(post)) return false
  // Same message number but a different picture: drop the old file so it is downloaded again.
  for (const ph of post.photos) {
    const before = old?.photos.find((x) => x.id === ph.id)
    if (before?.key && ph.key && before.key !== ph.key) await fs.rm(path.join(IMG_DIR, `${ph.id}.jpg`), { force: true })
  }
  return true
}

async function findNew() {
  let changed = 0
  let from = maxId() + 1
  const window = posts.size === 0 || tick % 30 === 0 ? DEEP_LOOKAHEAD : LOOKAHEAD
  for (;;) {
    const { found } = await getAll(range(from, window))
    for (const p of found) changed += await store(p)
    if (!found.length) return changed
    from = maxId() + 1
  }
}

/** Edited prices and deleted posts: always the newest posts, plus a rotating slice of older ones. */
async function recheck() {
  const ids = [...posts.keys()].sort((a, b) => b - a)
  const slice = ids.slice(60)
  const part = slice.slice(cursor, cursor + 120)
  cursor = cursor + 120 >= slice.length ? 0 : cursor + 120
  const batch = [...ids.slice(0, 60), ...part]
  const { found, missing } = await getAll(batch)
  let changed = 0
  for (const p of found) changed += await store(p)
  if (missing.length > 20 && missing.length > batch.length / 2) {
    // Group turned private or Telegram changed something: keep the catalogue as it is.
    throw new Error(`${missing.length} of ${batch.length} posts vanished at once, deletions ignored`)
  }
  return changed + drop(missing)
}

async function downloadPhotos(products) {
  const want = products.flatMap((p) => p.photos)
  const urls = new Map([...posts.values()].flatMap((p) => p.photos.map((x) => [x.id, x.url])))
  const todo = []
  for (const id of new Set(want)) if (!(await exists(path.join(IMG_DIR, `${id}.jpg`)))) todo.push(id)
  const save = async (id, url) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000) })
    if (!r.ok || !r.headers.get('content-type')?.startsWith('image/')) throw new Error(`photo ${id}: HTTP ${r.status}`)
    const f = path.join(IMG_DIR, `${id}.jpg`)
    await fs.writeFile(f + '.tmp', Buffer.from(await r.arrayBuffer()))
    await fs.rename(f + '.tmp', f)
  }
  const res = await pool(todo, IMAGE_CONCURRENCY, async (id) => {
    try {
      await save(id, urls.get(id))
    } catch {
      // Telegram's file links expire: ask for a fresh one once.
      const fresh = await fetchPost(id)
      const url = fresh.photos?.find((x) => x.id === id)?.url
      if (!url) throw new Error(`photo ${id}: gone`)
      await save(id, url)
    }
  })
  return { downloaded: res.filter((r) => !r.error).length, failed: res.filter((r) => r.error).length }
}

async function publish() {
  const built = buildProducts([...posts.values()])
  const { downloaded, failed } = await downloadPhotos(built)
  state.products = await withSavedPhotos(built)
  await savePosts()
  return { downloaded, failed }
}

export async function syncOnce() {
  let changed = 0
  const first = posts.size === 0
  await fetchPost(1) // is Telegram reachable at all? Throws within seconds during an outage
  const again = [...new Set([...[...posts.values()].filter((p) => p.doubt).map((p) => p.id), ...retry])].slice(0, 100)
  for (const p of posts.values()) if (p.unresolved && again.length < 100 && !again.includes(p.id) && (tries.get(p.id) ?? 0) < MAX_UNRESOLVED_RETRIES) again.push(p.id)
  if (again.length) {
    const { found, missing } = await getAll(again)
    changed += drop(missing)
    for (const p of found) {
      if (p.unresolved) tries.set(p.id, (tries.get(p.id) ?? 0) + 1)
      else tries.delete(p.id)
      changed += await store(p)
    }
  }
  changed += await findNew()
  if (!first && tick % 5 === 0) changed += await recheck()
  tick++
  // The first tick after a start always republishes, so parser changes and failed photos are picked up.
  let photos = null
  if (changed || !published) {
    photos = await publish()
    published = true
    if (changed) state.lastChange = new Date().toISOString()
  }
  state.lastCheck = new Date().toISOString()
  state.lastError = null
  return { changed, products: state.products.length, ...photos }
}

export async function startLoop() {
  for (;;) {
    try {
      const r = await syncOnce()
      if (r.changed) console.log(new Date().toISOString(), 'sync', r)
    } catch (e) {
      state.lastError = e.message
      console.error(new Date().toISOString(), 'sync failed:', e.message)
    }
    await new Promise((r) => setTimeout(r, config.pollSeconds * 1000))
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await load()
  // Each scheduled run is a fresh process, so pick a random slice of older posts to recheck.
  cursor = 120 * Math.floor(Math.random() * Math.max(1, Math.ceil((posts.size - 60) / 120)))
  tick = 5 * Math.floor(Math.random() * 30)
  console.log(await syncOnce())
}
