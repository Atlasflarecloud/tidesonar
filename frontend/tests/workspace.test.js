import test from 'node:test'
import assert from 'node:assert/strict'
import { ratingData, filterRows, compare, appleId, split, exampleRows } from '../src/data.js'
test('Apple IDs and multiline keyword input', () => {
  assert.equal(appleId('https://apps.apple.com/us/app/title/id12345?l=en'), 12345)
  assert.equal(appleId('12345'), 12345)
  assert.equal(appleId('text12345'), 0)
  assert.deepEqual(split('a，b\nc, a'), ['a', 'b', 'c'])
})
test('missing scores sort last and do not match a zero minimum', () => {
  const rows = [{ difficulty: null }, { difficulty: 0 }, { difficulty: 82 }]
  for (const dir of [1, -1]) assert.equal(compare(rows, 'difficulty', dir).at(-1).difficulty, null)
  assert.equal(
    filterRows(
      rows.map((k) => ({ ...k, term: 'Habit' })),
      '',
      [],
      { 'difficulty:min': '0' },
    ).length,
    2,
  )
})
test('exact, accent-insensitive and tag filters', () => {
  const rows = [{ term: 'Café', tags: [{ id: 1 }, { id: 2 }], is_active: true }]
  assert.equal(filterRows(rows, 'cafe', [1, 2], { state: 'active' }).length, 1)
  assert.equal(filterRows(rows, '"cafe"', [], {}).length, 0)
  assert.equal(filterRows(rows, '"Café"', [3], {}).length, 0)
})
test('rating changes exclude the initial count in each new store', () => {
  const h = [
    { day: '2026-01-01', country: 'us', count: 100, average: 5 },
    { day: '2026-01-02', country: 'gb', count: 100, average: 3 },
    { day: '2026-01-03', country: 'us', count: 98, average: 4 },
  ]
  const r = ratingData(h, '', '2026-01-02', '')
  assert.equal(r.days[0].average, 4)
  assert.equal(r.days[1].count, 198)
  assert.equal(r.net, -2)
  assert.equal(ratingData(h, 'gb', '', '2026-01-01').days.length, 0)
})
test('example competitor icons do not repeat in each row', () => {
  for (const k of exampleRows()) {
    assert.equal(new Set(k.leaders.map((a) => a.glyph)).size, 5)
    assert.ok(k.total >= k.current_rank)
    assert.equal(k.spark.at(-1), k.current_rank)
  }
})
