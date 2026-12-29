import config from './config.js'
import { fold } from '../public/card.js'

// ---------- text helpers ----------
const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu
const clean = (s) => s.replace(EMOJI, '').replace(/[⁠\u200b]/g, '').replace(/\s+/g, ' ').replace(/^[\s\-–—•·:|!.,*⃣]+|[\s\-–—•·|,*]+$/g, '').trim()
export const isRussian = (t) => {
  const ru = (t.match(/[ыщ]/gi) || []).length
  const uz = (t.match(/[қғўҳ]/gi) || []).length
  return ru > 2 && ru > uz
}

// ---------- prices ----------
const NUM = String.raw`\d{1,3}(?:[ .,\u00a0]\d{3})+|\d+`
const PRICE = new RegExp(
  String.raw`\$\s?(\d+(?:[.,]\d{1,2})?)(?!\d)|(\d+(?:[.,]\d{1,2})?)\s?\$|(${NUM})\s*(минг|ming)?\s*[сcs][ўуyuo][‘’ʻʼ\x60´']?[мm]`,
  'giu',
)
const OLD = /асл\s*нарх|asl\s*narx|обычн|оддий|oddiy|эски|eski|олдинги|oldingi|старая/iu
const NEW = /акци|aksiya|скидк|skidk|chegirma|чегирма|всего|финальн/iu

export function parsePrice(text) {
  const found = []
  for (const line of text.split('\n')) {
    const ms = [...line.matchAll(PRICE)]
    let from = 0
    ms.forEach((m, i) => {
      const lead = line.slice(from, m.index)
      from = m.index + m[0].length
      const cur = m[3] ? 'uzs' : 'usd'
      let value = m[3] ? Number(m[3].replace(/\D/g, '')) * (m[4] ? 1000 : 1) : Number((m[1] || m[2]).replace(',', '.'))
      if (!(value > 0) || (cur === 'uzs' && value < 5000)) return
      const arrow = /^\s*(→|➡|->|=>)/u.test(line.slice(from)) && ms[i + 1]
      // "Asl narx 30$ / 360 000": the second currency inherits the label of the first
      let tag = arrow || OLD.test(lead) ? 'old' : NEW.test(lead) ? 'new' : null
      if (!tag && i && /^[\s/(≈=~)тахминан]*$/iu.test(lead)) tag = found.at(-1)?.tag ?? null
      found.push({ cur, value, tag })
    })
  }
  if (!found.length) return null
  const out = {}
  for (const cur of ['usd', 'uzs']) {
    const all = found.filter((f) => f.cur === cur)
    if (!all.length) continue
    const sale = all.filter((f) => f.tag === 'new')
    const plain = all.filter((f) => !f.tag)
    const now = sale.length ? sale : plain.length ? plain : all
    out[cur] = Math.min(...now.map((f) => f.value))
    if (new Set(now.map((f) => f.value)).size > 1) out.from = true
    const before = all.filter((f) => f.tag === 'old' || (sale.length && !f.tag)).map((f) => f.value).filter((v) => v > out[cur])
    if (before.length && !out.from) out[cur === 'usd' ? 'oldUsd' : 'oldUzs'] = Math.max(...before)
  }
  return out
}

// ---------- titles ----------
const BRANDS =
  /\b(kos[eé]|dhc|rohto|shiseido|sana|hada labo|zara|muji|biore|bioré|senka|fancl|kao|lion|canmake|cezanne|kate|curel|minon|lululun|keana|nature made|now|orihiro|fino|itoh|asahi|meiji|grace one|chifure|cielo|kibana|carecera|locobase|insitu|nile|aqualabel|apagard|ora2|hythiol|clinique|lancome|dior|chanel|pola|albion|cleansing research|transino|melano cc|acnes|atrix|tenstar|matsukiyo|dr\.?ci|daiken|house of rose|nivea|smile|unlabel|grace|deonatulle|ettusais|suncut|allie|anessa|skin aqua|bi-chocola|coach|gap|uniqlo)\b/iu

const caps = (s) => (s.match(/(?<![\p{L}])[A-Z][A-Z0-9&.+'’-]{1,}(?![\p{L}])/gu) || []).length
function scoreTitle(line, i) {
  let s = -i * 0.9
  if (BRANDS.test(line)) s += 5
  s += Math.min(caps(line), 4) * 1.2
  if (/\s[—–|]\s/.test(line)) s += 1
  if (/[?]\s*$/.test(line)) s -= 4
  if (/!\s*$/.test(line)) s -= 1.5
  if (line.length > 110) s -= 4
  if (/:$/.test(line)) s -= 3
  if (/^(•|✔|✅|▪|🔹|\d\.)/u.test(line)) s -= 3
  return s
}

const shorten = (s, n) => (s.length <= n ? s : s.slice(0, n).replace(/[\s,;:—–-]+\S*$/, '') + '…')
const tidyCase = (s) =>
  // Shouted Cyrillic is hard to read on a card; Latin brand names keep their case.
  s.replace(/(?<![\p{L}])[А-ЯЁҒҚЎҲ]{2,}(?![\p{L}])/gu, (w) => w.toLowerCase()).replace(/^\p{L}/u, (c) => c.toUpperCase())

export function parseTitle(text) {
  const lines = text.split('\n').map((raw) => raw.trim()).filter(Boolean)
  const sentences = lines.slice(0, 9).flatMap((l) => l.split(/(?<=[?!])\s+(?=[\p{L}\d«"“])/u))
  const usable = sentences.map((raw, i) => ({ raw, line: clean(raw.replace(PRICE, '').replace(/нархи?|narxi?|цена/giu, '')), i }))
    .filter((l) => l.line.length > 2 && !/^@|t\.me\//.test(l.line))
  if (!usable.length) return null
  const best = usable.reduce((a, b) => (scoreTitle(b.line, b.i) > scoreTitle(a.line, a.i) ? b : a))
  let [name, ...rest] = best.line.split(/\s+[—–|]\s+|\s+-\s+/)
  // "Стилистлар танлови — ZARA HAIR Sea Spray": put the product first, the slogan second
  const branded = (s) => BRANDS.test(s) || caps(s) > 0
  if (rest.length && !branded(name)) {
    const i = rest.findIndex(branded)
    if (i >= 0) [name, rest] = [rest[i], [name, ...rest.filter((_, j) => j !== i)]]
  }
  // "ZARA — ..." or "Япониядан — X": one bare word says too little on its own
  if (rest.length && (name.length < 9 || (!caps(name) && !BRANDS.test(name)))) name = [name, rest.shift()].join(' — ')
  if (text.length < 140 && lines.length > 1) name = usable.map((l) => l.line).slice(0, 3).join(', ')
  return { name: tidyCase(shorten(clean(name).replace(/:$/, ''), 78)), tagline: tidyCase(shorten(clean(rest.join(' — ')), 110)), line: best.raw }
}

// ---------- categories ----------
export const CATEGORIES = [
  ['moda', 'Moda va aksessuarlar', /\bzara(?! hair)\b|sumka|сумк|кепка|kepka|футболк|джинс|қўй (тери|кожа)|100\s?%?\s*(кожа|пахта)|кроссовк|\bcoach\b|кўйлак|свитер|\b(citizen|seiko|casio|orient neo)\b|соатлар|духи|парфюм|parfum|ear cuff|shell pearl|pearl (earring|necklace)|сирға|marjon/iu],
  ['tana', "Tana va qo'l-oyoq", /foot cream|оёқ (крем|терла|ҳид)|оёқларингиз|oyoq (krem|terla|hid)/iu],
  ['bolalar', 'Bolalar uchun', /\bkids\b|\bbaby\b(?! body)|болалар учун|болажон|bolalar uchun|bolajon|чақалоқ|gabby|ўйинчоқ|кичкинто/iu],
  ['tish', 'Tish parvarishi', /tish past|тиш паст|тишлар|tishlar|\bora[2²]|apagard|зубн|toothpaste|lightee/iu],
  ['koz', "Ko'z uchun", /ko.?z tomchi|кўз томчи|капли для глаз|vita 40|rohto z|rohto v|digi eye|smile 40|eye drop|lycee|лютеин|lutein/iu],
  ['makiyaj', 'Makiyaj', /mascara|\b(eye)?lash|киприк|kiprik|тушь|помада|pomada|\blip\b|gloss|\bbb\b|\bcc cream|cushion|кушон|powder|пудра|pudra|тональ|foundation|eyeliner|румяна|(?<!\p{L})тени(?!\p{L})|makiyaj uchun/iu],
  ['soch', 'Soch parvarishi', /shampoo|shampun|шампун|soch|соч|hair|волос|scalp/iu],
  ['vitamin', 'Vitaminlar', /vitamin (?!c (serum|cream|repair|gel))|витамин|vitamin|таблет|tablet|капсул|kapsul|capsul|omega|омега|\bdha\b|calcium|кальций|biotin|биотин|collagen (?!in\b|gel|cream|mask)|probiotic|пробиотик|spirulina|\biron\b|\bzinc\b|supplement|қўшимча|gummy/iu],
  ['tana', "Tana va qo'l-oyoq", /body|тана |tana |қўл |hand cream|оёқ|oyoq|foot|deo|дезодорант|dezodorant|скраб|мыло|совун|sovun/iu],
  ['yuz', 'Yuz parvarishi', /serum|сыворот|сивирит|крем|krem|cream|тонер|toner|лосьон|losyon|lotion|mask|маска|niqob|ниқоб|patch|патч|essence|emulsion|эмульс|cleansing|пенка|ko.?pik|spf|юз|yuz|тери|teri|кож/iu],
]
export function categorize(name, text) {
  const head = name + '\n' + text.split('\n').slice(0, 4).join('\n')
  for (const src of [name, head, text])
    for (const [slug, , re] of CATEGORIES) {
      // Fashion words turn up in passing inside long skincare texts
      if (slug === 'moda' && src === text && text.length > 300) continue
      if (re.test(src)) return slug
    }
  return 'boshqa'
}

// ---------- posts -> products ----------
export const isSeller = (p) => p.author === config.group.toLowerCase() || config.sellers.includes(p.author)
const minutes = (a, b) => Math.abs(new Date(a) - new Date(b)) / 60000

/** Collapse album messages (each embed repeats the whole album) into single units. */
export function toUnits(posts) {
  const owner = new Map()
  const units = []
  for (const p of posts.filter((x) => !x.missing && isSeller(x)).sort((a, b) => a.id - b.id)) {
    const known = p.photos.map((x) => owner.get(x.id)).find(Boolean)
    if (known) {
      if (!known.text) known.text = p.text
      for (const ph of p.photos) if (!owner.has(ph.id)) known.photos.push(ph), owner.set(ph.id, known)
      known.last = p.id
      continue
    }
    const u = { id: p.id, last: p.id, date: p.date, text: p.text, photos: [...p.photos] }
    for (const ph of p.photos) owner.set(ph.id, u)
    units.push(u)
  }
  return units
}

/** Join "photo, then text" posts and attach the Russian version that often follows. */
export function mergeUnits(units) {
  const out = []
  let photos = []
  let prev = null
  for (const u of units) {
    const near = prev && u.id - prev.last <= 3 && minutes(u.date, prev.date) <= 3
    if (!near) photos = []
    if (!u.text) {
      photos.push(...u.photos)
    } else {
      const cur = out.at(-1)
      const ru = isRussian(u.text)
      if (!u.photos.length && !photos.length && near && ru && cur && !cur.ru && !isRussian(cur.text) && cur.last === prev.last) {
        cur.ru = u.text
        cur.last = u.last
      } else {
        out.push({ ...u, photos: u.photos.length ? u.photos : photos })
      }
      photos = []
    }
    prev = u
  }
  return out
}

const words = (t) => new Set(fold(t).match(/[\p{L}\d]{3,}/gu) || [])
const overlap = (a, b) => {
  let n = 0
  for (const w of a) if (b.has(w)) n++
  return n / (a.size + b.size - n || 1)
}

export function buildProducts(posts) {
  const all = []
  for (const u of mergeUnits(toUnits(posts))) {
    if (!u.photos.length) continue
    const title = parseTitle(u.text)
    if (!title) continue
    const price = parsePrice(u.text) ?? (u.ru ? parsePrice(u.ru) : null)
    // Without a price only a clear product post counts; announcements and articles stay out.
    if (!price && !(u.text.length > 200 && BRANDS.test(title.name))) continue
    all.push({ u, title, price })
  }
  // The seller reposts products: the newest priced post wins, unpriced ones only fill gaps.
  all.sort((a, b) => !!b.price - !!a.price || b.u.id - a.u.id)
  const kept = []
  const products = []
  for (const { u, title, price } of all) {
    // Short captions ("Zara 450 000") describe different items, so only long texts are compared.
    const w = u.text.length > 140 ? words(u.text) : null
    if (w && kept.some((k) => overlap(k, w) > 0.72)) continue
    if (w) kept.push(w)
    products.push({
      id: u.id,
      date: u.date,
      name: title.name,
      tagline: title.tagline,
      titleLine: title.line,
      category: categorize(title.name, u.text),
      price,
      text: u.text,
      ...(u.ru && { ru: u.ru }),
      photos: u.photos.map((p) => p.id),
    })
  }
  return products.sort((a, b) => b.id - a.id)
}
