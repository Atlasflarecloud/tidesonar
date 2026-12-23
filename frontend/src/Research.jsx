import React, { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Search, Plus, ArrowUpDown } from 'lucide-react'
import { api, appleId, query, toggle, compare, filterRows, time } from './data'
import { useDesk, Page, Copy, Pager, Icon, Meter, Status, SearchBox } from './common'

function Reviews({ result }) {
  const { go, choose, apps, country, run } = useDesk()
  const [id, filter] = useState(''),
    [stars, rate] = useState(''),
    [q, set] = useState('')
  const reviews = result.reviews.filter(
    (r) =>
      (!id || +id === r.app_id) &&
      (!stars || r.rating === +stars) &&
      (r.title + r.body).toLowerCase().includes(q.toLowerCase()),
  )
  const track = (a) =>
    run(async () =>
      choose(
        apps.find((x) => x.app_id === a.app_id) ||
          (await api('apps', { app_id: a.app_id, name: a.name, developer: a.developer, country })),
      ),
    )
  return (
    <>
      <div className="overflow-auto border rounded-xl">
        <table className="gridtable">
          <thead>
            <tr>
              {['排名', '应用', '评分', '评分数', '更新', '分类', '价格', '操作'].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.apps.map((a, i) => (
              <tr key={a.app_id}>
                <td>{i + 1}</td>
                <td>
                  <div className="row">
                    <Icon item={a} />
                    <div className="max-w-72 truncate">
                      <a href={a.url} target="_blank" rel="noopener" className="action">
                        {a.name}
                      </a>
                      <div className="text-xs text-muted-foreground">
                        {a.developer} {a.flags.join(' · ')}
                      </div>
                    </div>
                  </div>
                </td>
                <td>{a.rating?.toFixed(2) || '—'}</td>
                <td>{a.rating_count.toLocaleString()}</td>
                <td>{a.updated.slice(0, 10)}</td>
                <td>{a.genre}</td>
                <td>{a.price}</td>
                <td>
                  <div className="row">
                    <button
                      className="action"
                      onClick={() => go('reverse', { target: a.app_id, auto: true })}
                    >
                      反查关键词
                    </button>
                    <Button size="sm" variant="outline" onClick={() => track(a)}>
                      追踪
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!result.apps.length && <p className="hint">该区没有匹配结果。</p>}
      {result.withReviews && (
        <div className="panel">
          <h3>用户评价 · {reviews.length} 条</h3>
          <div className="row flex-wrap">
            <select
              aria-label="评价应用"
              className="field max-w-64"
              value={id}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">全部应用</option>
              {result.apps.map((a) => (
                <option key={a.app_id} value={a.app_id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              aria-label="星级"
              className="field"
              value={stars}
              onChange={(e) => rate(e.target.value)}
            >
              <option value="">全部评分</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} 星
                </option>
              ))}
            </select>
            <SearchBox value={q} set={set} placeholder="搜索评论内容" />
          </div>
          {reviews.map((r, i) => (
            <article key={i} className="border-t pt-3 space-y-1">
              <small>
                {result.apps.find((a) => a.app_id === r.app_id)?.name} · {r.date.slice(0, 10)}
              </small>
              <h3>
                <span className="text-amber-700">{'★'.repeat(r.rating)}</span> {r.title}
              </h3>
              <p className="max-w-prose leading-6">{r.body}</p>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
function Candidates({ result, target }) {
  const { app, add, open, country, rows, sequence, busy, run, go } = useDesk()
  const [data, put] = useState(result),
    [q, set] = useState(''),
    [ids, pick] = useState([]),
    [hide, change] = useState(false),
    [sort, by] = useState([]),
    [page, jump] = useState(0),
    [filters, filter] = useState({})
  const known = new Set(
    app.demo ? [] : rows.filter((k) => k.country === country).map((k) => k.term.toLowerCase()),
  )
  const list = compare(
    filterRows(data, q, [], filters).filter((k) => !hide || !known.has(k.term.toLowerCase())),
    ...sort,
  )
  const selected = list.filter((k) => ids.includes(k.term))
  const terms = selected.map((k) => k.term)
  const current = Math.min(page, Math.max(0, Math.ceil(list.length / 50) - 1))
  const validate = () =>
    sequence(selected, async (k) => {
      const r = await api(
        'keyword-insights?' + query({ country, platform: app.platform, term: k.term, refresh: true }),
      )
      const rank = r.apps.find((a) => a.app_id === target)?.rank
      put((prev) =>
        prev.map((a) =>
          a.term === k.term
            ? { ...a, total: r.apps.length, rank, checked: true, difficulty: r.difficulty }
            : a,
        ),
      )
    })
  return (
    <div className="space-y-3">
      <div className="row flex-wrap gap-4">
        <SearchBox value={q} set={set} placeholder="搜索候选词" />
        <label className="row">
          <Checkbox checked={hide} onCheckedChange={change} />
          隐藏已追踪
        </label>
        {['popularity', 'difficulty', 'rank'].map((field) => (
          <div key={field} className="row text-xs">
            {field === 'popularity' ? '热度' : field === 'rank' ? '排名' : '难度'}
            {['min', 'max'].map((k, i) => {
              const key = field + ':' + k
              return (
                <input
                  key={key}
                  aria-label={key}
                  type="number"
                  className="field w-20"
                  min="0"
                  max={field === 'rank' ? 200 : 100}
                  placeholder={i ? '最高' : '最低'}
                  value={filters[key] || ''}
                  onChange={(e) => filter({ ...filters, [key]: e.target.value })}
                />
              )
            })}
          </div>
        ))}
      </div>
      <div className="spread flex-wrap">
        <div className="row">
          <button className="action" onClick={() => pick(list.slice(0, 100).map((k) => k.term))}>
            选前 {Math.min(100, list.length)} 项
          </button>
          <button onClick={() => pick([])}>清空</button>
          <small>已选 {terms.length}</small>
        </div>
        <div className="row flex-wrap">
          {!!terms.length && <Copy text={terms.join('\n')} />}
          <Button disabled={!!busy || !terms.length} variant="outline" onClick={validate}>
            查询榜单与难度
          </Button>
          <Button disabled={!!busy || !terms.length} onClick={() => run(() => add(terms, [country]))}>
            <Plus />
            加入追踪
          </Button>
        </div>
      </div>
      <div className="overflow-auto border rounded-xl max-h-[55vh]">
        <table className="gridtable">
          <thead>
            <tr>
              <th>
                <Checkbox
                  aria-label="全选候选词"
                  checked={!!list.length && terms.length === list.length}
                  onCheckedChange={(v) => pick(v ? list.map((k) => k.term) : [])}
                />
              </th>
              {Object.entries({
                term: '候选词',
                reason: '来源',
                rank: '目标排名',
                popularity: '热度',
                difficulty: '难度',
                total: '榜单应用',
              }).map(([field, title]) => (
                <th key={field}>
                  <button className="row" onClick={() => by([field, sort[0] === field ? -sort[1] : 1])}>
                    {title}
                    <ArrowUpDown size={12} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.slice(current * 50, current * 50 + 50).map((k) => (
              <tr key={k.term} data-active={ids.includes(k.term)}>
                <td>
                  <Checkbox
                    aria-label={k.term}
                    checked={ids.includes(k.term)}
                    onCheckedChange={() => pick(toggle(ids, k.term))}
                  />
                </td>
                <td>
                  <button className="action" onClick={() => open('rank', { k })}>
                    {k.term}
                  </button>{' '}
                  {known.has(k.term) && <small>追踪中</small>}
                </td>
                <td title={k.sources?.join(', ')}>
                  {k.reason} {k.category}
                </td>
                <td title={k.last_seen ? time(k.last_seen) : ''}>
                  {target
                    ? (k.rank ?? (k.checked ? '未上榜' : k.last_rank ? '历史 #' + k.last_rank : '—'))
                    : '—'}
                </td>
                <td>
                  <Meter n={k.popularity} />
                </td>
                <td>
                  <Meter n={k.difficulty} hard />
                </td>
                <td>{k.total ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && (
        <p className="hint">
          没有匹配的候选词。可更换商店、调整筛选条件或
          <button className="action" onClick={() => go('settings')}>
            导入热度表
          </button>
          。
        </p>
      )}
      <Pager page={current} set={jump} n={list.length} />
    </div>
  )
}
export function Research() {
  const { app, tab, country, request, settings, stores, open, go } = useDesk()
  const probe = tab === 'probe',
    verify = tab === 'verify'
  const [mode, switchMode] = useState(
    request.mode || (!request.target && app.app_id <= 0 ? 'extract' : 'reverse'),
  )
  const [seed, set] = useState(request.seed || (app.demo ? 'habit tracker' : '')),
    [target, edit] = useState(String(request.target || (app.app_id > 0 ? app.app_id : ''))),
    [category, cat] = useState(''),
    [depth, level] = useState(0),
    [ai, enable] = useState(false),
    [reviews, include] = useState(!!request.auto && verify),
    [limit, max] = useState(verify ? 5 : 100),
    [pages, more] = useState(1),
    [state, show] = useState({})
  const reverse = !probe && !verify,
    hot = reverse && mode === 'hot',
    byId = reverse && mode === 'reverse'
  const unsupported = probe && !stores.find((s) => s.code === country)?.front
  async function search(e) {
    e?.preventDefault()
    const term = seed.trim(),
      id = byId ? appleId(target) : Math.max(0, app.app_id)
    show({ loading: true })
    try {
      const match = { term, country, platform: app.platform }
      let data,
        errors = []
      if (verify) {
        data = await api('verify', { term, country, reviews, limit, pages })
        data.withReviews = reviews
        errors = data.errors
      } else if (probe) {
        const r = await api('probe', { seed: term, country, depth, limit })
        data = r.hints.map((k) => ({
          ...k,
          country,
          reason: '联想第 ' + k.best_rank + ' · 出现 ' + k.appearances + ' 次',
        }))
        errors = r.errors
      } else {
        if (mode === 'extract') await api('keyword-insights?' + query(match))
        data = await api(
          'discover?' +
            query({
              ...match,
              app_id: id,
              category: hot ? category : '',
              hot,
              extract: mode === 'extract',
              ai: byId && ai,
            }),
        )
      }
      show({ data, errors, id })
    } catch (e) {
      show({ error: e.message })
    }
  }
  useEffect(() => {
    if (request.auto && !unsupported && (byId ? appleId(target) : seed.trim())) search()
  }, [])
  return (
    <Page
      title={probe ? '关键词挖掘' : verify ? '竞品与评价' : '推荐与反查'}
      sub={
        probe
          ? '从 App Store 搜索联想中找长尾词。扩展层数越高，查询耗时越长。'
          : verify
            ? '查询 iPhone 搜索结果和近期公开评价，可按应用及星级筛选。'
            : '排名来自本机采集的公开榜单。标题、联想与 AI 生成的候选词可选中后验证。'
      }
    >
      <div className="panel">
        {reverse && (
          <div className="row flex-wrap">
            {[
              ['reverse', '按应用反查'],
              ['extract', '从榜单提词'],
              ['hot', '分类热词'],
            ].map(([k, v]) => (
              <Button
                key={k}
                variant={mode === k ? 'default' : 'ghost'}
                disabled={state.loading}
                onClick={() => {
                  switchMode(k)
                  show({})
                }}
              >
                {v}
              </Button>
            ))}
          </div>
        )}
        <form onSubmit={search} className="space-y-3">
          <div className="row flex-wrap">
            {byId && (
              <Input
                className="flex-1 min-w-48"
                value={target}
                onChange={(e) => edit(e.target.value)}
                placeholder="应用 ID 或 App Store 链接"
              />
            )}
            {hot ? (
              <Input
                className="flex-1"
                value={category}
                onChange={(e) => cat(e.target.value)}
                placeholder="导入的热度分类，留空查看全部"
              />
            ) : (
              <Input
                className="flex-1 min-w-40"
                value={seed}
                onChange={(e) => set(e.target.value)}
                placeholder={byId ? '联想种子词（可选）' : '输入关键词'}
              />
            )}
            <Button
              disabled={state.loading || unsupported || (byId ? !appleId(target) : !hot && !seed.trim())}
            >
              <Search />
              {byId ? '反查' : hot ? '查看热词' : probe ? '挖掘' : verify ? '搜索' : '提取竞品词'}
            </Button>
            {!hot && !byId && (
              <Button
                variant="outline"
                type="button"
                disabled={!seed.trim()}
                onClick={() => open('rank', { k: { term: seed.trim(), country } })}
              >
                查看榜单
              </Button>
            )}
          </div>
          <div className="row flex-wrap text-[13px]">
            {byId && (
              <label className="row">
                <Checkbox disabled={!settings.ai} checked={ai} onCheckedChange={enable} />
                本地 AI 推荐{!settings.ai && '（未配置 Ollama）'}
              </label>
            )}
            {hot && (
              <button type="button" className="action" onClick={() => go('settings')}>
                导入搜索热度 CSV
              </button>
            )}
            {probe && (
              <label>
                扩展深度{' '}
                <select className="field" value={depth} onChange={(e) => level(+e.target.value)}>
                  {[0, 1, 2].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            )}
            {!reverse && (
              <label>
                结果上限{' '}
                <input
                  className="field w-24"
                  type="number"
                  min={1}
                  max={verify ? 200 : 5000}
                  required
                  value={limit || ''}
                  onChange={(e) => max(+e.target.value)}
                />
              </label>
            )}
            {verify && (
              <>
                <label className="row">
                  <Checkbox checked={reviews} onCheckedChange={include} />
                  获取评论
                </label>
                {reviews && (
                  <select className="field" value={pages} onChange={(e) => more(+e.target.value)}>
                    <option value="1">每个应用 1 页</option>
                    <option value="2">每个应用 2 页</option>
                  </select>
                )}
              </>
            )}
            {unsupported && <span className="negative">当前商店不提供联想，请更换商店。</span>}
          </div>
        </form>
      </div>
      <Status {...state} />
      {!!state.errors?.length && (
        <details className="negative">
          <summary>{state.errors.length} 项请求异常</summary>
          {state.errors.join(' · ')}
        </details>
      )}
      {state.data &&
        (verify ? (
          <Reviews result={state.data} />
        ) : (
          <Candidates result={state.data} target={state.id} />
        ))}
    </Page>
  )
}
