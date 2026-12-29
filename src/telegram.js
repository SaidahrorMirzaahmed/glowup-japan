import config from './config.js'

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
export const decode = (s) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
    if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''
  })

const strip = (h) => decode(h.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))

/** Parse one t.me embed page. Returns null when the page is neither a post nor "not found". */
export function parseEmbed(id, html) {
  if (!html.includes('data-post=')) {
    return /tgme_widget_message_error[^>]*>\s*Post not found/.test(html) ? { id, missing: true } : null
  }
  if (!html.includes('</html>')) return null // truncated response
  const textM = html.match(/js-message_text"[^>]*>([\s\S]*?)<\/div>/)
  const authorM = html.match(/tgme_widget_message_author[^>]*>([\s\S]*?)<\/div>/)
  // First link is the sender; members without a public username have no link at all.
  const author = authorM?.[1].match(/^\s*<a class="tgme_widget_message_author_name" href="https:\/\/t\.me\/([^"/?]+)"/)?.[1] ?? null
  // Under load Telegram serves posts with an empty sender name. That is "unknown", not "a stranger".
  const unresolved = !author && !strip(authorM?.[1].split('&nbsp;in&nbsp;')[0] ?? '').trim()
  const photos = []
  for (const [tag] of html.matchAll(/<a class="tgme_widget_message_photo_wrap[^>]*>/g)) {
    const url = tag.match(/background-image:url\('([^']+)'\)/)?.[1]
    const mid = Number(tag.match(/href="https:\/\/t\.me\/[^/"]+\/(\d+)/)?.[1] ?? id)
    const key = tag.match(/photo_wrap (\d{8,})/)?.[1]
    if (url && !photos.some((p) => p.id === mid)) photos.push({ id: mid, url: decode(url), ...(key && { key }) })
  }
  return {
    id,
    date: html.match(/datetime="([^"]+)"/)?.[1] ?? null,
    author: author?.toLowerCase() ?? null,
    ...(unresolved && { unresolved }),
    text: textM ? strip(textM[1]).trim() : '',
    photos,
  }
}

/** Fetch a post; throws on network trouble so callers never mistake an outage for a deletion. */
export async function fetchPost(id) {
  let last
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`https://t.me/${config.group}/${id}?embed=1&mode=tme`, { signal: AbortSignal.timeout(15000) })
      if (r.ok) {
        const post = parseEmbed(id, await r.text())
        if (post) return post
      }
      last = new Error(`post ${id}: HTTP ${r.status}, unreadable page`)
    } catch (e) {
      last = e
    }
    await new Promise((r) => setTimeout(r, 500 * 2 ** attempt))
  }
  throw last
}

/** Run fn over items with limited concurrency; failures are returned, not thrown. */
export async function pool(items, size, fn) {
  const out = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        try {
          out[i] = { value: await fn(items[i]) }
        } catch (error) {
          out[i] = { error }
        }
      }
    }),
  )
  return out
}
