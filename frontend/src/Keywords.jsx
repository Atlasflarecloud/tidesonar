import React, { useState, useEffect, useRef } from 'react'
import {
  SlidersHorizontal,
  Columns3,
  ChevronsUpDown,
  ArrowUp,
  ArrowDown,
  MoreHorizontal,
  StickyNote,
  Pause,
  ChevronDown,
  Search,
  X,
  Info,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { toast } from 'sonner'
import { useDesk, Menu, Tool, Icon, Tip, Meter, Pager, SearchBox } from './common'
import { api, toggle, filterRows, compare, time, relative } from './data'
const label = {
  term: '关键词',
  note: '备注',
  popularity: '热度',
  difficulty: '难度',
  current_rank: '排名',
  change: '排名趋势',
  total: '榜单应用',
  updated: '更新于',
}
const cols = Object.keys(label)
const help = {
  popularity: '来自导入的搜索热度（0–100），点击数值可导入。',
  difficulty: '前十竞争估算，综合标题匹配度、评分数和星级。',
  total: 'Apple 公开搜索最多 200 项，点击查看详情。',
  change: '最近最多 30 天，点击查看完整历史。',
}
function Spark({ item: k }) {
  const [r, g, b] =
    k.change > 0 || k.trend === 'new'
      ? [15, 163, 114]
      : k.change < 0 || k.trend === 'lost'
        ? [233, 79, 98]
        : [124, 133, 156]
  const color = 'rgb(' + [r, g, b] + ')'
  const values = k.spark.filter(Boolean)
  if (values.length === 0) return '—'
  if (values.length === 1) return <span className="text-xs text-muted-foreground">首次记录</span>
  const lo = Math.min(...values),
    range = Math.max(...values) - lo || 1
  const path = k.spark
    .map((v, i) =>
      v
        ? (k.spark[i - 1] ? 'L' : 'M') +
          ((i * 84) / Math.max(1, k.spark.length - 1) + 2) +
          ' ' +
          (3 + (18 * (v - lo)) / range) +
          'l.1 0'
        : '',
    )
    .join(' ')
  return (
    <svg viewBox="0 0 88 24" className="w-20 h-6" aria-label="排名走势">
      <path
        d={path}
        fill="none"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke={color}
      />
    </svg>
  )
}
function Delta({ k }) {
  const up = k.trend === 'new' || k.change > 0
  const Arrow = up ? ArrowUp : ArrowDown
  if (k.trend === 'unknown' || k.trend === 'out' || k.change === 0)
    return <span className="text-muted-foreground">–</span>
  return (
    <span className={'inline-flex items-center text-xs font-medium ' + (up ? 'positive' : 'negative')}>
      <Arrow size={13} />
      {k.trend === 'new' ? '新' : k.trend === 'lost' ? '出榜' : Math.abs(k.change)}
    </span>
  )
}
function Cell({ field, k }) {
  const { open, settings, go } = useDesk()
  const [translation, set] = useState('')
  async function hover() {
    if (!settings.deepl || !localStorage.translateHover || translation) return
    set('正在翻译…')
    try {
      set(
        (await api('translate', { text: k.term, target_lang: localStorage.translateLang || 'ZH' }))
          .translations[0].text,
      )
    } catch (e) {
      set(e.message)
    }
  }
  const edit = () => open('note', { k }),
    hist = () => open('history', { k })
  switch (field) {
    case 'term':
      return (
        <Tip text={translation || k.term + ' · ' + k.country.toUpperCase()}>
          <button
            onMouseEnter={hover}
            onClick={edit}
            className="row gap-1.5 max-w-full font-medium text-[14px] hover:text-primary"
          >
            {k.tags.map((t) => (
              <i
                key={t.id}
                className="size-2 rounded-full shrink-0"
                title={t.name}
                style={{ background: t.color }}
              />
            ))}
            <span className="truncate">{k.term}</span>
            {!k.is_active && <Pause size={12} />}
          </button>
        </Tip>
      )
    case 'note':
      return (
        <button
          aria-label={'编辑备注 ' + k.term}
          onClick={edit}
          title={k.note || '添加备注'}
          className="block max-w-full truncate text-xs text-muted-foreground hover:text-primary"
        >
          {k.note || <StickyNote className="text-[#a4abbb]" size={15} />}
        </button>
      )
    case 'popularity':
      return (
        <button className="w-full" title={k.source || '点击导入热度'} onClick={() => go('settings')}>
          <Meter n={k.popularity} />
        </button>
      )
    case 'difficulty':
      return <Meter n={k.difficulty} hard />
    case 'current_rank':
      return (
        <button className="row hover:text-primary" onClick={hist}>
          <b className="font-semibold">{k.current_rank ?? (k.updated ? '出榜' : '—')}</b>
          {k.current_rank != null || k.trend === 'lost' ? <Delta k={k} /> : null}
        </button>
      )
    case 'change':
      return (
        <button onClick={hist} title="查看排名历史">
          <Spark item={k} />
        </button>
      )
    case 'total':
      return (
        <button
          className="row gap-1.5 hover:text-primary"
          aria-label={'查看榜单 ' + k.term}
          onClick={() => open('rank', { k })}
        >
          {k.leaders.slice(0, 4).map((a, i) => (
            <span key={i} title={a.name}>
              <Icon item={a} size={23} />
            </span>
          ))}
          <span className="text-xs text-muted-foreground">
            {k.total == null ? '查询 ↗' : k.total > 4 ? '+' + (k.total - 4) : k.total || '无'}
          </span>
        </button>
      )
    case 'updated':
      return (
        <span className="text-xs text-muted-foreground" title={time(k.updated || k.checked)}>
          {relative(k.updated || k.checked)}
        </span>
      )
  }
}
export function Keywords() {
  const {
    rows,
    app,
    country,
    setCountry,
    period,
    setPeriod,
    tagIds,
    setTags,
    open,
    tags,
    run,
    refresh,
    update,
    go,
  } = useDesk()
  const [q, set] = useState(''),
    [ids, select] = useState([]),
    [sort, by] = useState([]),
    [filters, filter] = useState({}),
    [page, jump] = useState(0),
    [all, setAll] = useState(false)
  const [prefs, save] = useState(() => JSON.parse(localStorage.tideView || '{}'))
  const order = prefs.order || cols
  const hidden = prefs.hidden || []
  const search = useRef(),
    drag = useRef()
  const visible = order.filter((k) => !hidden.includes(k))
  const list = compare(
    filterRows(
      rows.filter((k) => all || k.country === country),
      q,
      tagIds,
      filters,
    ),
    ...sort,
  )
  const pos = Math.min(page, Math.max(0, Math.ceil(list.length / 50) - 1))
  const chosen = list.filter((k) => ids.includes(k.id))
  useEffect(() => {
    select([])
    jump(0)
  }, [country, q, tagIds, filters, all])
  useEffect(() => {
    const keys = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        open('add')
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
        e.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  function view(newValues) {
    const v = { ...prefs, ...newValues }
    save(v)
    localStorage.tideView = JSON.stringify(v)
  }
  function move(k) {
    if (!order.includes(drag.current)) return
    const next = order.filter((c) => c !== drag.current)
    next.splice(order.indexOf(k), 0, drag.current)
    view({ order: next })
  }
  const action = (action, items = chosen, tag) =>
    run(async () => {
      if (app.demo) return open('app', { terms: items.map((k) => k.term), countries: ['us'] })
      if (action === 'delete' && !confirm('永久删除 ' + items.length + ' 个词及其排名历史？')) return
      await api('apps/' + app.id + '/batch', { ids: items.map((k) => k.id), action, confirm: true, tag })
      select([])
      refresh()
    })
  const nonempty = Object.values(filters).filter(Boolean).length + tagIds.length
  const reset = () => {
    set('')
    setTags([])
    filter({})
  }
  const change = (key, value) => filter({ ...filters, [key]: value })
  const width = {
    term: undefined,
    note: 70,
    popularity: '11.8%',
    difficulty: '11.8%',
    current_rank: 84,
    change: 104,
    total: 177,
    updated: 94,
  }
  return (
    <>
      <div className="spread flex-wrap gap-2 px-4 sm:px-5 my-4">
        <SearchBox value={q} set={set} inputRef={search} className="w-64 max-sm:w-full" />
        <div className="row flex-wrap">
          <select
            className="field"
            aria-label="排名变化周期"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            {[
              ['7', '近 7 天'],
              ['30', '近 30 天'],
              ['90', '近 90 天'],
              ['365', '近一年'],
              ['0', '自首次记录'],
            ].map(([n, t]) => (
              <option key={n} value={n}>
                {t}
              </option>
            ))}
          </select>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline">
                <SlidersHorizontal />
                筛选{nonempty > 0 && ' · ' + nonempty}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 space-y-3 max-h-[70vh] overflow-auto">
              <div className="spread">
                <h3>关键词筛选</h3>
                <button className="action" onClick={reset}>
                  重置
                </button>
              </div>
              <label className="spread">
                显示所有商店
                <Switch checked={all} onCheckedChange={setAll} />
              </label>
              <select
                className="field w-full"
                value={filters.state || ''}
                onChange={(e) => change('state', e.target.value)}
              >
                {Object.entries({
                  '': '所有状态',
                  active: '追踪中',
                  paused: '已暂停',
                  new: '新上榜',
                  lost: '已掉榜',
                  out: '未上榜',
                }).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              {['popularity', 'difficulty', 'current_rank', 'change', 'total'].map((key) => (
                <div className="row" key={key}>
                  <span className="w-20 text-sm">{key === 'change' ? '排名变化' : label[key]}</span>
                  {['min', 'max'].map((op) => (
                    <input
                      key={op}
                      className="field w-20"
                      type="number"
                      placeholder={op === 'min' ? '最低' : '最高'}
                      value={filters[key + ':' + op] || ''}
                      onChange={(e) => change(key + ':' + op, e.target.value)}
                    />
                  ))}
                </div>
              ))}
            </PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline">
                <Columns3 />
                显示
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="space-y-3 max-h-[75dvh] overflow-auto">
              <div className="spread">
                紧凑行高
                <Switch checked={!!prefs.dense} onCheckedChange={(dense) => view({ dense })} />
              </div>
              <p className="hint">拖动表头排序，宽度以像素为单位。</p>
              {order.map((k) => (
                <div key={k} className="spread">
                  <label className="row">
                    <Checkbox
                      disabled={k === 'term'}
                      checked={!hidden.includes(k)}
                      onCheckedChange={() => view({ hidden: toggle(hidden, k) })}
                    />
                    {label[k]}
                  </label>
                  <input
                    className="field w-24"
                    min="56"
                    max="480"
                    type="number"
                    placeholder="自动"
                    value={prefs[k] || ''}
                    onChange={(e) => view({ [k]: e.target.value })}
                  />
                </div>
              ))}
              <button
                className="action"
                onClick={() => {
                  save({})
                  localStorage.removeItem('tideView')
                }}
              >
                恢复默认
              </button>
            </PopoverContent>
          </Popover>
        </div>
      </div>
      {chosen.length > 0 && (
        <div className="row flex-wrap bg-violet-50 px-5 py-2">
          <b>已选 {chosen.length}</b>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              navigator.clipboard
                .writeText(chosen.map((k) => k.term).join(','))
                .then(() => toast.success('已复制'))
            }
          >
            复制词
          </Button>
          <Button variant="outline" size="sm" onClick={() => open('copy', { items: chosen, from: app })}>
            复制到其他应用或商店
          </Button>
          <Button variant="outline" size="sm" onClick={() => open('share', { items: chosen })}>
            分享图
          </Button>
          <Menu
            items={[
              ['刷新所选', () => update(chosen, true)],
              ['暂停', () => action('pause')],
              ['恢复', () => action('resume')],
              ...tags.flatMap((t) => [
                ['添加 · ' + t.name, () => action('tag', chosen, t.id)],
                ['移除 · ' + t.name, () => action('untag', chosen, t.id)],
              ]),
              ['删除所选', () => action('delete'), true],
            ]}
          >
            <Button size="sm" variant="outline">
              批量操作
              <ChevronDown />
            </Button>
          </Menu>
          <Tool title="取消选择" icon={X} onClick={() => select([])} />
        </div>
      )}
      <div className="flex-1 overflow-auto border-y">
        <table
          className={'gridtable table-fixed min-w-[960px] keyword-table ' + (prefs.dense ? 'dense' : '')}
        >
          <thead>
            <tr>
              <th className="w-10">
                <Checkbox
                  aria-label="选择所有匹配项"
                  checked={
                    !!list.length && chosen.length === list.length
                      ? true
                      : chosen.length
                        ? 'indeterminate'
                        : false
                  }
                  onCheckedChange={(on) => select(on ? list.map((k) => k.id) : [])}
                />
              </th>
              {visible.map((k) => {
                const Sort = sort[0] === k ? (sort[1] === 1 ? ArrowUp : ArrowDown) : ChevronsUpDown
                return (
                  <th
                    key={k}
                    style={{ width: prefs[k] ? Math.max(56, Math.min(480, +prefs[k])) : width[k] }}
                    draggable
                    onDragStart={() => (drag.current = k)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => move(k)}
                  >
                    <button
                      className="row gap-1 max-w-full overflow-hidden"
                      title={help[k]}
                      onClick={() => by([k, sort[0] === k ? -sort[1] : 1])}
                    >
                      {label[k]}
                      <Sort size={13} className="text-slate-400" />
                    </button>
                  </th>
                )
              })}
              <th className="w-11"></th>
            </tr>
          </thead>
          <tbody>
            {list.slice(pos * 50, pos * 50 + 50).map((k) => (
              <tr key={k.id} data-active={ids.includes(k.id)}>
                <td>
                  <Checkbox
                    aria-label={k.term}
                    checked={ids.includes(k.id)}
                    onCheckedChange={() => select(toggle(ids, k.id))}
                  />
                </td>
                {visible.map((field) => (
                  <td key={field} className="overflow-hidden">
                    <Cell field={field} k={k} />
                    {field === 'term' && all && <small>{k.country.toUpperCase()}</small>}
                  </td>
                ))}
                <td className="pl-0!">
                  <Menu
                    items={[
                      [
                        app.demo ? '使用该示例词' : '刷新排名',
                        () =>
                          app.demo
                            ? open('app', { terms: [k.term], countries: [k.country] })
                            : update([k], true),
                      ],
                      ['编辑备注与标签', () => open('note', { k })],
                      [
                        '提取竞品关键词',
                        () => {
                          setCountry(k.country)
                          go('reverse', { mode: 'extract', seed: k.term, auto: true })
                        },
                      ],
                      [
                        '查看用户评价',
                        () => {
                          setCountry(k.country)
                          go('verify', { seed: k.term, auto: true })
                        },
                      ],
                      !app.demo && [
                        k.is_active ? '暂停' : '恢复',
                        () => action(k.is_active ? 'pause' : 'resume', [k]),
                      ],
                      !app.demo && ['删除', () => action('delete', [k]), true],
                    ]}
                  >
                    <button aria-label={k.term + ' 操作'} className="s-icon">
                      <MoreHorizontal size={16} />
                    </button>
                  </Menu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && (
          <div className="grid place-items-center text-center gap-3 my-20">
            <Search className="text-primary" />
            <h3>{nonempty || q ? '没有符合条件的词' : '当前商店暂无关键词'}</h3>
            <Button onClick={() => (nonempty || q ? reset() : open('add'))}>
              {nonempty || q ? '清除筛选' : '添加关键词'}
            </Button>
          </div>
        )}
      </div>
      <footer className="spread px-5 py-3 flex-wrap">
        <span className="row text-xs text-muted-foreground">
          <Info size={14} />
          {app.demo
            ? '示例工作区 · 热度与排名仅供演示'
            : '热度来自导入 · 难度为本地估算 · 榜单最多 200 项'}
        </span>
        <Pager n={list.length} page={pos} set={jump} />
      </footer>
    </>
  )
}
