import test from 'node:test'
import assert from 'node:assert/strict'
import { store, drop, known } from '../src/sync.js'

const T = Date.parse('2026-12-01T10:00:00Z')
const min = (n) => T + n * 60000
const post = (id, o) => ({ id, date: '2026-12-01T09:00:00+00:00', author: 'salokhitdinova', text: 'DHC 14$', photos: [{ id, key: '1' }], ...o })

test('one false "not found" does not remove a post', async () => {
  await store(post(1), T)
  assert.equal(drop([1], min(0)), 0)
  assert.ok(known(1))
  await store(post(1), min(5)) // it is there after all
  assert.equal(known(1).doubt, undefined)
  assert.equal(drop([1], min(12)), 0) // the wait starts again
  assert.ok(known(1))
})

test('a post missing in every check for 10 minutes is removed', async () => {
  await store(post(2), T)
  assert.equal(drop([2], min(0)), 0)
  assert.equal(drop([2], min(5)), 0)
  assert.equal(drop([2], min(10)), 1)
  assert.equal(known(2), undefined)
})

test('an empty answer does not wipe text or photos, real edits apply at once', async () => {
  await store(post(3), T)
  assert.equal(await store(post(3, { text: '' }), min(0)), false)
  assert.equal(known(3).text, 'DHC 14$')
  assert.equal(await store(post(3, { text: 'DHC 12$' }), min(1)), true)
  assert.equal(known(3).text, 'DHC 12$')
  assert.equal(known(3).doubt, undefined)
  assert.equal(await store(post(3, { photos: [] }), min(2)), false)
  assert.equal(await store(post(3, { photos: [] }), min(13)), true)
  assert.equal(known(3).photos.length, 0)
})
