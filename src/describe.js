import { esc } from '../public/card.js'

const HOWTO = /^[^\p{L}]*(қўллаш|қўлланиш|қўлланилиши|қабул қилиш|истеъмол қилиш|фойдаланиш (усули|тартиби)|ишлатиш|qo.?llash|qo.?llanilishi|qabul qilish|iste.?mol qilish|foydalanish (usuli|tartibi)|ishlatish|способ применения|применение|как (использовать|принимать))/iu
const CONTACT = /@\w{5,}|murojaat va buyurtma|t\.me\//iu
const BULLET = /^\s*(?:[•·▪▫●◦*-]|[✔✅☑🔹🔸]\uFE0F?)\s*/u

function blockHtml(lines) {
  let html = ''
  let list = []
  const flush = () => {
    if (list.length) html += `<ul>${list.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`
    list = []
  }
  for (const line of lines) {
    if (BULLET.test(line)) {
      const t = line.replace(BULLET, '').trim()
      if (t) list.push(t)
    } else {
      flush()
      html += line.length < 80 && /:$/.test(line) ? `<h3>${esc(line)}</h3>` : `<p>${esc(line)}</p>`
    }
  }
  flush()
  return html
}

/** Turn a post into page sections: description and, when the seller wrote one, how to use. */
export function describe(text, titleLine) {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.split('\n').map((l) => l.trim()).filter((l) => l && l !== titleLine && !CONTACT.test(l)))
    .filter((b) => b.length)
  const about = []
  const howto = []
  for (let i = 0; i < blocks.length; i++) {
    const at = blocks[i].findIndex((l) => HOWTO.test(l))
    if (at < 0 || howto.length) {
      about.push(blocks[i])
      continue
    }
    if (at > 0) about.push(blocks[i].slice(0, at))
    const part = blocks[i].slice(at)
    // The section already has a heading, so drop the seller's own one: "Қўллаш усули: ..."
    const rest = part[0].match(/^[^:]{0,45}:\s*(.*)$/)
    if (rest) rest[1] ? (part[0] = rest[1]) : part.shift()
    else if (part[0].length < 45) part.shift()
    if (part.length) howto.push(part)
    else if (blocks[i + 1]) howto.push(blocks[++i])
  }
  return { about: about.map(blockHtml).join(''), howto: howto.map(blockHtml).join('') }
}
