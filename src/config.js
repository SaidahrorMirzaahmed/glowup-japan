import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

export default {
  group: process.env.TG_GROUP || 'japan_vitamins_uz1',
  orderUser: process.env.ORDER_USER || 'Salokhitdinova',
  // Only posts by these @usernames become products, so members' questions never reach the site.
  // The group itself (anonymous admin) is always allowed.
  sellers: (process.env.SELLERS || 'Salokhitdinova').split(',').map((s) => s.trim().replace(/^@/, '').toLowerCase()),
  port: Number(process.env.PORT || 3000),
  siteUrl: (process.env.SITE_URL || '').replace(/\/$/, ''),
  pollSeconds: Number(process.env.POLL_SECONDS || 60),
  dataDir: process.env.DATA_DIR || path.join(root, 'data'),
  publicDir: path.join(root, 'public'),
}
