import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePrice, parseTitle, buildProducts, categorize } from '../src/parse.js'
import { parseEmbed } from '../src/telegram.js'
import { describe } from '../src/describe.js'
import { filter, fold, card } from '../public/card.js'

test('price formats used in the group', () => {
  const cases = [
    ['26$', { usd: 26 }],
    ['Нархи: $16 / 192 500 сўм', { usd: 16, uzs: 192500 }],
    ['💰 Нархи: 35$ / 420 000 сўм', { usd: 35, uzs: 420000 }],
    ['430,000cўм', { uzs: 430000 }], // Latin c
    ["Narxi: 20$ / 240 000 so‘m", { usd: 20, uzs: 240000 }],
    ['30$ → 25$', { usd: 25, oldUsd: 30 }],
    ['Асл нархи -280,000сўм\nСкидкада-240,000сўм', { uzs: 240000, oldUzs: 280000 }],
    ['Обычная цена: 38$\nЦена по акции: 28$', { usd: 28, oldUsd: 38 }],
    ['Cream-20$\nRefill -15$', { usd: 15, from: true }],
    ['300 000 сўмдан 360 000 сўмгача', { uzs: 300000, from: true }],
    ['12 мл | 3-тоифали', null],
  ]
  for (const [text, want] of cases) assert.deepEqual(parsePrice(text), want, text)
})

test('title prefers the product name over the slogan', () => {
  assert.equal(parseTitle('🍂 ҚУРУҚ ТЕРИГА ҚИШКИ ҲИМОЯ! 🇯🇵\n\n🧴 LOCOBASE REPAIR CREAM\nҚуруқ тери учун намловчи крем. ' + 'x'.repeat(120)).name, 'LOCOBASE REPAIR CREAM')
})

const post = (id, o) => ({ id, date: '2026-12-01T10:00:00+00:00', author: 'salokhitdinova', text: '', photos: [], ...o })
const pic = (...ids) => ids.map((id) => ({ id, url: 'u' }))
const long = 'DHC BIOTIN — соч учун витамин\n' + 'Соч ва тирноқларни қўллаб қувватлайди, кунига битта капсула, олтмиш кунлик миқдор қадоқда мавжуд, япон сифати ва ишончли таркиб '

test('albums, split posts, translations, reposts and strangers', () => {
  const ps = buildProducts([
    post(1, { text: 'ZARA сумка\n400 000 сўм', photos: pic(1, 2) }),
    post(2, { text: 'ZARA сумка\n400 000 сўм', photos: pic(1, 2) }),
    post(10, { photos: pic(10) }),
    post(11, { text: 'ROHTO Z кўз томчиси\n14$' }),
    post(12, { text: 'ROHTO Z капли для глаз, быстрый эффект, чтобы вы были довольны\n14$' }),
    post(20, { text: long + '15$', photos: pic(20) }),
    post(40, { text: long + '18$', photos: pic(40) }),
    post(50, { author: 'someone', text: 'Менда ҳам бор 5$', photos: pic(50) }),
    post(60, { missing: true }),
  ])
  assert.deepEqual(ps.map((p) => p.id), [40, 11, 1])
  assert.equal(ps[0].price.usd, 18)
  assert.deepEqual(ps[1].photos, [10])
  assert.match(ps[1].ru, /капли/)
  assert.deepEqual(ps[2].photos, [1, 2])
})

test('embed parsing: deleted, broken and sender', () => {
  assert.deepEqual(parseEmbed(5, '<div class="tgme_widget_message_error" dir="auto">Post not found</div>'), { id: 5, missing: true })
  assert.equal(parseEmbed(5, '<html>Too many requests</html>'), null)
  assert.equal(parseEmbed(5, '<div data-post="x/5"> cut off'), null)
  const html = `<div data-post="g/7"><div class="tgme_widget_message_author x"><a class="tgme_widget_message_author_name" href="https://t.me/Seller1">S</a>&nbsp;in&nbsp;<a class="tgme_widget_message_owner_name" href="https://t.me/g">G</a></div><a class="tgme_widget_message_photo_wrap 123456789 1_2" href="https://t.me/g/7" style="background-image:url('https://c/x.jpg')"></a><div class="tgme_widget_message_text js-message_text" dir="auto">A &amp; B<br/>&#036;14</div><time datetime="2026-12-01T00:00:00+00:00"></html>`
  assert.deepEqual(parseEmbed(7, html), { id: 7, date: '2026-12-01T00:00:00+00:00', author: 'seller1', text: 'A & B\n$14', photos: [{ id: 7, url: 'https://c/x.jpg', key: '123456789' }] })
})

test('search ignores script, and post text is escaped', () => {
  const items = [{ name: 'Соч учун', category: 'soch', search: fold('Соч учун шампунь') }]
  assert.equal(filter(items, { q: 'soch shampun' }).length, 1)
  assert.equal(filter(items, { q: 'soch', c: 'yuz' }).length, 0)
  assert.ok(!card({ id: 1, name: '<img onerror=x>', label: 'a', price: null, photo: 1 }).includes('<img onerror'))
  assert.ok(!describe('<script>1</script>\n\nabc').about.includes('<script>'))
})

test('how-to-use section is split out, contact lines removed', () => {
  const d = describe('DHC\n\nТаркиб яхши\n\nҚўллаш усули:\nКунига 1 та.\n\n📩 Murojaat va buyurtmalar uchun:\n@Salokhitdinova', 'DHC')
  assert.equal(d.howto, '<p>Кунига 1 та.</p>')
  assert.equal(d.about, '<p>Таркиб яхши</p>')
})

test('categories', () => {
  assert.equal(categorize('ZARA HAIR Sea Spray', ''), 'soch')
  assert.equal(categorize('Zara', ''), 'moda')
  assert.equal(categorize('DHC Vitamin D', ''), 'vitamin')
  assert.equal(categorize('Yuzni chuqur tozalash', ''), 'yuz') // "-lash" is a suffix, not eyelashes
})

test('a post served without its sender name keeps the known sender', async () => {
  const page = (who) => `<div data-post="g/7"><div class="tgme_widget_message_author x">${who}&nbsp;in&nbsp;<a class="tgme_widget_message_owner_name" href="https://t.me/g">G</a></div><div class="tgme_widget_message_text js-message_text">A</div></html>`
  const blank = parseEmbed(7, page('<span class="tgme_widget_message_author_name"><span dir="auto"></span></span>'))
  const linked = parseEmbed(7, page('<a class="tgme_widget_message_author_name" href="https://t.me/Salokhitdinova"><span>I</span></a>'))
  const stranger = parseEmbed(7, page('<span class="tgme_widget_message_author_name"><span dir="auto">Ali</span></span>'))
  assert.equal(blank.unresolved, true)
  assert.equal(linked.unresolved, undefined)
  assert.equal(stranger.unresolved, undefined)
  const { store } = await import('../src/sync.js')
  assert.equal(await store(linked), true)
  assert.equal(await store(blank), false, 'no change, so the product stays')
  assert.equal(await store(stranger), true)
  assert.equal(await store({ ...stranger, text: 'boshqa gap' }), false, "members' words are not stored")
})
