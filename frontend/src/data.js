export const platforms = { ios: 'iPhone', ipados: 'iPad', macos: 'Mac', visionos: 'visionOS · 通用搜索' }
export const sample = {
  id: 0,
  app_id: 0,
  name: 'Habit Flow',
  country: 'us',
  platform: 'ios',
  demo: true,
}
export const sampleTags = ['核心词', '长尾词', '竞品词'].map((name, i) => ({
  name,
  id: i + 1,
  color: ['#7454eb', '#179d80', '#f09031'][i],
}))
export const icons = [
  'Habit Flow',
  'Streaks',
  'Focus Log',
  'Daily',
  'Grow',
  'Stride',
  'Sunrise',
  'Day One',
  'Fitness',
  'Tick',
  'Goal Log',
  'Routine',
  'Pulse',
  'Water',
  'Journal',
  'Clock',
  'Planner',
  'Mood',
]
const samples = [
  ['habit tracker', 82, 74, 3, 2, 1],
  ['daily habits', 69, 56, 7, 4, 1],
  ['habit builder', 65, 48, 1, 0, 1],
  ['goal tracker', 76, 81, 12, -3, 1],
  ['streaks', 71, 77, 8, 1, 3],
  ['morning routine', 58, 42, 4, 6, 2],
  ['habit planner', 54, 39, 2, 1, 2],
  ['routine tracker', 61, 63, 16, -2, 1],
  ['productivity', 89, 92, 38, 5, 1],
  ['daily checklist', 49, 35, 5, 0, 2],
  ['focus timer', 73, 68, 21, -4, 3],
  ['life organizer', 43, 51, 9, 3, 2],
  ['self improvement', 56, 64, 18, 2, 2],
  ['day planner', 66, 76, 11, -2, 3],
  ['personal goals', 36, 24, 7, 5, 2],
  ['track habits', 52, 45, 1, 1, 1],
]
export function exampleRows(days = 30) {
  return samples.map(([term, popularity, difficulty, current_rank, change, tag], i) => {
    const spark = Array.from({ length: 30 }, (_, n) =>
      Math.max(
        1,
        current_rank +
          Math.round(
            (change * (29 - n)) / 29 +
              Math.sin(n * 0.72 + i) * 1.4 +
              Math.sin(n * 2.87 + i) * 1.1 +
              Math.cos(n * 0.31 + i) * 1.5,
          ),
      ),
    )
    spark[29] = current_rank
    spark[0] = current_rank + change
    const leaders = Array.from({ length: 5 }, (_, n) => ((i * 5 + n * 7 + 1) % 17) + 1)
    if (current_rank <= 5) leaders[current_rank - 1] = 0
    return {
      term,
      popularity,
      difficulty,
      current_rank,
      change: days == 7 ? spark[23] - current_rank : change,
      spark,
      trend: 'ranked',
      tags: [sampleTags[tag - 1]],
      is_active: true,
      note: '',
      id: i + 1,
      country: 'us',
      total: Math.max(current_rank, 10 + ((i * 5) % 8)),
      leaders: leaders.map((glyph) => ({ glyph, name: icons[glyph] })),
      updated: new Date(Date.now() - 60000 * (5 + i * 3)).toISOString().slice(0, -1),
    }
  })
}
export const api = async (path, body, method) => {
  const r = await fetch('/api/' + path, {
    method: method || (body === undefined ? 'GET' : 'POST'),
    headers: {
      'Content-Type': typeof body === 'string' ? 'text/plain' : 'application/json',
      'X-TideSonar': 'local',
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  const data = await r.json().catch(() => null)
  if (!r.ok)
    throw Error(
      typeof data?.detail === 'string' ? data.detail : data?.detail?.[0]?.msg || '请求失败 ' + r.status,
    )
  return data
}
export const query = (o) => new URLSearchParams(o).toString()
export const appleId = (v) =>
  Number(
    String(v)
      .trim()
      .match(/(?:^|\/id)(\d+)(?:[/?#]|$)/)?.[1] || 0,
  )
export const split = (t) => [
  ...new Set(
    t
      .split(/[,，\n]+/)
      .map((v) => v.trim())
      .filter(Boolean),
  ),
]
export const toggle = (list, item) =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
export const signed = (n) => (n == null ? '—' : (n > 0 ? '+' : '') + Number(n.toFixed(2)))
export const time = (v) => (v ? new Date(v + 'Z').toLocaleString('zh-CN', { hour12: false }) : '未查询')
export function relative(v) {
  if (!v) return '—'
  const minutes = Math.floor((Date.now() - Date.parse(v + 'Z')) / 60000)
  return minutes < 1
    ? '刚刚'
    : minutes < 60
      ? minutes + ' 分钟前'
      : minutes < 1440
        ? Math.floor(minutes / 60) + ' 小时前'
        : Math.floor(minutes / 1440) + ' 天前'
}
export function compare(rows, key, dir = 1) {
  if (!key) return rows
  const get = (r) =>
    key === 'change' ? (r.trend === 'lost' ? -201 : r.trend === 'new' ? 201 : r.change) : r[key]
  return [...rows].sort((a, b) => {
    const x = get(a),
      y = get(b)
    return x == null || y == null
      ? (x == null) - (y == null)
      : dir * (typeof x === 'string' ? x.localeCompare(y) : x - y)
  })
}
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
export function filterRows(rows, q, tags, filters) {
  const search = q.trim().toLowerCase()
  return rows.filter(
    (k) =>
      (/^".*"$/.test(search)
        ? k.term.toLowerCase() === search.slice(1, -1)
        : fold(k.term + ' ' + (k.note || '')).includes(fold(search))) &&
      tags.every((t) => k.tags.some((v) => v.id === t)) &&
      Object.entries(filters).every(([key, v]) => {
        if (v === '' || v == null) return true
        if (key === 'state')
          return v === 'active' ? k.is_active : v === 'paused' ? !k.is_active : v === k.trend
        const [k1, op] = key.split(':')
        return k[k1] != null && (op === 'min' ? k[k1] >= +v : k[k1] <= +v)
      }),
  )
}
export function ratingData(history, store, start, end) {
  const items = history.filter((r) => (!store || store === r.country) && (!end || r.day <= end))
  const current = new Map(),
    groups = new Map(),
    days = [],
    base = new Map()
  for (const r of items) {
    if (!groups.has(r.day)) groups.set(r.day, [])
    groups.get(r.day).push(r)
  }
  for (const [day, rows] of groups) {
    let diff = 0,
      compared = false
    for (const r of rows) {
      const p = current.get(r.country)
      if (p) {
        diff += r.count - p.count
        compared = true
      }
      if (!base.has(r.country) || day < start) base.set(r.country, r.count)
      current.set(r.country, {
        ...r,
        diff: p ? r.count - p.count : null,
        change: r.average != null && p?.average != null ? r.average - p.average : null,
      })
    }
    if (day < start) continue
    let count = 0,
      n = 0,
      sum = 0
    for (const r of current.values()) {
      count += r.count
      if (r.average != null) {
        n += r.count
        sum += r.count * r.average
      }
    }
    days.push({ day, count, average: n ? sum / n : null, diff: compared ? diff : null })
  }
  const latest = days.length ? [...current.values()].sort((a, b) => b.count - a.count) : []
  return { days, latest, net: latest.reduce((n, r) => n + r.count - base.get(r.country), 0) }
}
