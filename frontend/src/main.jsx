import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster, toast } from 'sonner'
import {
  Radar,
  Plus,
  Settings2,
  PanelLeft,
  Globe2,
  Search,
  Waypoints,
  MoreHorizontal,
  Tags,
  KeyRound,
  Compass,
  Folder,
  Star,
  RefreshCw,
  Lightbulb,
  PanelLeftClose,
} from 'lucide-react'
import { api, sample, sampleTags, exampleRows, platforms, query, toggle } from './data'
import { Context, useDesk, Menu, Icon, Tool, Country, Status } from './common'
import { Keywords } from './Keywords'
import { Details } from './Details'
import { Research } from './Research'
import { Ratings, Locales, Settings } from './Panels'
import './style.css'

const params = new URLSearchParams(location.search)
const initial = Number(location.pathname.match(/^\/apps\/(\d+)/)?.[1] || localStorage.activeApp || 0)
const initialTab =
  { '/probe': 'probe', '/verify': 'verify', '/tools': params.has('app') ? 'reverse' : 'settings' }[
    location.pathname
  ] ||
  params.get('tab') ||
  'keys'
const views = {
  keys: '关键词',
  ratings: '评分趋势',
  probe: '关键词挖掘',
  verify: '竞品与评价',
  reverse: '推荐与反查',
  local: '商店与翻译',
  settings: '数据与设置',
}
function SideApp({ item }) {
  const { app, choose, open, saveApp, deleteApp } = useDesk()
  const [image, setImage] = useState('')
  useEffect(() => {
    if (item.app_id <= 0) return
    let alive = true
    const key = 'icon:' + item.app_id
    if (localStorage[key]) setImage(localStorage[key])
    else
      api('lookup/' + item.app_id + '?country=' + item.country)
        .then((r) => {
          if (alive && r.icon) {
            localStorage[key] = r.icon
            setImage(r.icon)
          }
        })
        .catch(() => {})
    return () => {
      alive = false
    }
  }, [item.app_id])
  return (
    <div
      className={
        'row gap-0 rounded-xl pr-1 ' +
        (app.id === item.id ? 'bg-[#eae7fb] text-[#3c3098]' : 'hover:bg-slate-100')
      }
    >
      <button
        className="row gap-2.5 flex-1 min-w-0 text-left pl-2.5 py-2.5"
        onClick={() => choose(item)}
      >
        <Icon item={{ ...item, icon: image }} size={36} />
        <div className="min-w-0">
          <div className="text-[13px] font-semibold truncate">{item.name}</div>
          <div className="text-xs mt-0.5 text-muted-foreground">
            {item.paused ? '已暂停' : platforms[item.platform]}
            {item.app_id < 0 ? ' · 临时' : ''}
          </div>
        </div>
      </button>
      {item.demo ? (
        <Badge variant="outline" className="bg-white/80 text-primary mr-1 border-violet-200">
          示例
        </Badge>
      ) : (
        <Menu
          items={[
            [
              item.paused ? '恢复自动更新' : '暂停自动更新',
              () => saveApp(item, { paused: !item.paused }),
            ],
            ['编辑应用和分组', () => open('editApp', { item })],
            item.app_id < 0 && ['迁移到正式应用', () => open('copy', { from: item })],
            item.app_id > 0 && [
              '在 App Store 查看',
              () =>
                window.open(
                  'https://apps.apple.com/' + item.country + '/app/id' + item.app_id,
                  '_blank',
                  'noopener',
                ),
            ],
            '-',
            ['删除应用', () => deleteApp(item), true],
          ]}
        >
          <button className="s-icon" aria-label="管理应用">
            <MoreHorizontal size={16} />
          </button>
        </Menu>
      )}
    </div>
  )
}
function Sidebar() {
  const { apps, app, open, tags, tagIds, setTags, tab, go, rows, collapse, settings } = useDesk()
  const [filter, setFilter] = useState(''),
    [folders, order] = useState(JSON.parse(localStorage.folderOrder || '[]'))
  const groups = [...new Set(apps.map((a) => a.folder || ''))].sort(
    (a, b) => folders.indexOf(a) - folders.indexOf(b),
  )
  const drag = useRef('')
  function move(g) {
    const src = drag.current
    if (!groups.includes(src) || src === g) return
    let next = groups.filter((x) => x !== src)
    next.splice(groups.indexOf(g), 0, src)
    order(next)
    localStorage.folderOrder = JSON.stringify(next)
  }
  return (
    <aside className="w-[224px] xl:w-[244px] h-full flex flex-col bg-[#f7f8fb] border-r shrink-0">
      <div className="spread pl-5 pr-3 h-16 shrink-0">
        <div className="row gap-2.5">
          <span className="size-8 rounded-[10px] bg-primary shadow-sm text-white grid place-items-center">
            <Radar size={22} />
          </span>
          <span className="text-[18px] font-bold tracking-tight">TideSonar</span>
        </div>
        <Tool title="收起侧栏" icon={PanelLeftClose} onClick={collapse} />
      </div>
      <div className="overflow-y-auto flex-1 px-3 pb-4">
        <div className="spread mt-4 mb-2">
          <span className="sectionlabel">我的应用</span>
          <Tool title="添加应用" icon={Plus} onClick={() => open('app')} />
        </div>
        {apps.length > 5 && (
          <input
            className="field w-full mb-2"
            placeholder="搜索应用"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        )}
        {apps.length ? (
          groups.map((g) => (
            <div key={g} className="space-y-1">
              {g && (
                <div
                  draggable
                  onDragStart={() => (drag.current = g)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => move(g)}
                  className="row cursor-grab sectionlabel py-1"
                >
                  <Folder size={14} />
                  {g}
                </div>
              )}
              {apps
                .filter(
                  (a) =>
                    a.folder === g &&
                    (a.name + ' ' + a.developer).toLowerCase().includes(filter.toLowerCase()),
                )
                .map((a) => (
                  <SideApp item={a} key={a.id} />
                ))}
            </div>
          ))
        ) : (
          <SideApp item={sample} />
        )}
        <button className="side mt-1 text-muted-foreground!" onClick={() => open('app')}>
          <Plus size={16} />
          添加应用
        </button>
        <Separator className="my-5" />
        <div className="sectionlabel mb-2">研究工具</div>
        {[
          [Compass, 'reverse'],
          [Search, 'probe'],
          [Waypoints, 'verify'],
          [Globe2, 'local'],
        ].map(([I, t]) => (
          <button key={t} className="side" data-active={tab === t} onClick={() => go(t)}>
            <I size={16} />
            {views[t]}
          </button>
        ))}
        <Separator className="my-5" />
        <div className="spread mb-1">
          <span className="sectionlabel">关键词标签</span>
          <Tool title="管理标签" icon={Plus} onClick={() => open('tags')} />
        </div>
        {tags.map((t) => (
          <button
            key={t.id}
            className="side"
            data-active={tagIds.includes(t.id)}
            onClick={() => {
              go('keys')
              setTags(toggle(tagIds, t.id))
            }}
          >
            <span className="size-2.5 rounded-full ml-1" style={{ background: t.color }} />
            <span className="truncate">{t.name}</span>
            <span className="ml-auto text-xs text-muted-foreground">
              {rows.filter((k) => k.tags.some((a) => a.id === t.id)).length}
            </span>
          </button>
        ))}
        {!tags.length && (
          <button className="side" onClick={() => open('tags')}>
            <Tags size={16} />
            创建标签
          </button>
        )}
      </div>
      <div className="p-3 border-t">
        <button className="side" data-active={tab === 'settings'} onClick={() => go('settings')}>
          <Settings2 size={17} />
          数据与设置
        </button>
        <div className="row text-xs text-muted-foreground pl-3 pt-2 pb-1">
          <span className="size-2 rounded-full bg-emerald-500" />
          本机服务在线 <span className="ml-auto mr-2">v0.4.0</span>
        </div>
      </div>
    </aside>
  )
}
function Desk() {
  const [apps, setApps] = useState([]),
    [id, setId] = useState(initial),
    [stores, setStores] = useState([]),
    [settings, setSettings] = useState({}),
    [rows, putRows] = useState([]),
    [tags, putTags] = useState([]),
    [tagIds, setTags] = useState([]),
    [period, setPeriod] = useState('30'),
    [country, setCountry] = useState(params.get('country') || ''),
    [modal, pop] = useState(params.has('add') ? { type: 'app' } : null),
    [tab, setTab] = useState(views[initialTab] ? initialTab : 'keys'),
    [side, show] = useState(window.innerWidth >= 1190),
    [load, setLoad] = useState({ loading: true }),
    [busy, progress] = useState(''),
    [revision, bump] = useState(0),
    [request, research] = useState({
      target: params.get('app'),
      seed: params.get('term') || params.get('seed') || '',
    })
  const app = apps.find((a) => a.id === id) || apps[0] || sample
  const stop = useRef(false),
    generation = useRef(0)
  const close = () => pop(null)
  function open(type, more = {}) {
    if (window.innerWidth < 1190) show(false)
    pop({ type, ...more })
  }
  function route(a, t) {
    history.replaceState(null, '', (a.id ? '/apps/' + a.id : '/') + '?tab=' + t)
  }
  function go(t, req = {}) {
    if (app.demo && (t === 'keys' || t === 'ratings')) setCountry('us')
    if (window.innerWidth < 1190) show(false)
    close()
    setTab(t)
    route(app, t)
    research(req)
  }
  function choose(a) {
    if (a.id !== app.id) {
      setLoad({ loading: true })
      putRows([])
      putTags([])
    }
    localStorage.activeApp = a.id
    setId(a.id)
    setCountry(a.country)
    setTags([])
    go('keys')
    route(a, 'keys')
  }
  async function run(fn) {
    try {
      return await fn()
    } catch (e) {
      toast.error(e.message || '操作失败')
    }
  }
  async function reload() {
    const v = ++generation.current
    try {
      const [list, s, conf] = await Promise.all(['apps', 'storefronts', 'settings'].map((p) => api(p)))
      const a = list.find((a) => a.id === id) || list[0] || sample
      const [keys, labels] = a.demo
        ? [exampleRows(period), sampleTags]
        : await Promise.all([api('apps/' + a.id + '/keywords?days=' + period), api('tags')])
      if (v !== generation.current) return
      setApps(list)
      putTags(labels)
      putRows(keys)
      setStores(s)
      setSettings(conf)
      setLoad({})
      if (id !== a.id) setId(a.id)
      if (
        (a.demo && ['keys', 'ratings'].includes(tab)) ||
        !country ||
        !s.some((item) => item.code === country)
      )
        setCountry(a.country)
      setTags((old) => old.filter((t) => labels.some((label) => label.id === t)))
    } catch (e) {
      if (v === generation.current) setLoad({ error: e.message })
    }
  }
  useEffect(() => {
    reload()
  }, [id, period, revision])
  useEffect(() => {
    const m = matchMedia('(min-width:1190px)')
    const change = () => show(m.matches)
    m.addEventListener('change', change)
    return () => m.removeEventListener('change', change)
  }, [])
  const refresh = () => bump((n) => n + 1)
  const saveApp = (item, changes) =>
    run(async () => {
      await api('apps/' + item.id, changes, 'PUT')
      refresh()
      close()
    })
  const deleteApp = (item) =>
    run(async () => {
      if (!confirm('删除「' + item.name + '」及其所有排名、关键词和评分历史？')) return
      await api('apps/' + item.id, undefined, 'DELETE')
      if (app.id === item.id) {
        setId(0)
        setCountry('')
        setTab('keys')
        setTags([])
        history.replaceState(null, '', '/')
      }
      refresh()
    })
  async function sequence(list, task, done = refresh) {
    if (busy) return toast.info('已有任务进行中')
    stop.current = false
    let n = 0,
      failed = 0,
      error = ''
    try {
      for (const k of list) {
        if (stop.current) break
        progress('查询 ' + ++n + ' / ' + list.length + ' · ' + (k.term || k))
        try {
          await task(k)
        } catch (e) {
          failed++
          error = e.message
        }
        if (n < list.length && !stop.current) await new Promise((r) => setTimeout(r, 3000))
      }
    } finally {
      progress('')
      done()
      toast[failed ? 'error' : 'success'](
        '成功 ' +
          (n - failed) +
          ' 项，失败 ' +
          failed +
          ' 项，未执行 ' +
          (list.length - n) +
          ' 项。' +
          error,
      )
    }
  }
  function update(ks, manual = false) {
    if (app.demo) return open('app')
    const selected = ks.filter((k) => manual || k.is_active)
    if (!selected.length) return toast.info('没有可刷新的关键词')
    return sequence(selected, (k) => api('rankings/keywords/' + k.id + '/track', {}))
  }
  async function add(terms, countries, actual = app) {
    if (actual.demo) return open('app', { terms, countries })
    if (!terms.length || !countries.length) return toast.error('请输入关键词并选择商店')
    const base = 'apps/' + actual.id
    const r = await api(base + '/batch', { terms, countries })
    close()
    choose(actual)
    setCountry(countries[0])
    refresh()
    toast.success('新增 ' + r.added + '，重复跳过 ' + r.skipped)
    if (r.added) {
      const all = await api(base + '/keywords')
      const set = new Set(terms.map((t) => t.toLowerCase()))
      await sequence(
        all.filter(
          (k) =>
            !k.updated && k.is_active && set.has(k.term.toLowerCase()) && countries.includes(k.country),
        ),
        (k) => api('rankings/keywords/' + k.id + '/track', {}),
      )
    }
  }
  const context = {
    app,
    apps,
    stores,
    settings,
    rows,
    tags,
    tagIds,
    setTags,
    tab,
    go,
    choose,
    open,
    close,
    modal,
    country,
    setCountry,
    period,
    setPeriod,
    run,
    saveApp,
    deleteApp,
    refresh,
    update,
    add,
    sequence,
    busy,
    request,
    collapse: () => show(false),
  }
  if (load.loading || load.error)
    return (
      <div className="grid place-content-center h-dvh">
        <Status {...load} />
        {load.error && <Button onClick={reload}>重试</Button>}
      </div>
    )
  const work = tab === 'keys' || tab === 'ratings'
  const counts = {}
  rows.forEach((k) => (counts[k.country] = (counts[k.country] || 0) + 1))
  return (
    <Context.Provider value={context}>
      <div className="flex h-dvh overflow-hidden">
        {side && (
          <>
            <button
              aria-label="关闭导航"
              className="fixed inset-0 bg-black/25 z-20 min-[960px]:hidden"
              onClick={() => show(false)}
            />
            <div className="max-[1189px]:fixed max-[1189px]:inset-y-0 max-[1189px]:z-30">
              <Sidebar />
            </div>
          </>
        )}
        <main className="flex-1 min-w-0 flex flex-col">
          <header className="row min-h-16 border-b px-3 sm:px-5 flex-wrap gap-2 py-3">
            {!side && (
              <button
                className="row max-w-40 font-semibold mr-1"
                aria-label="展开侧栏"
                onClick={() => show(true)}
              >
                <PanelLeft className="shrink-0" size={17} />
                <span className="truncate">{work ? app.name : 'TideSonar'}</span>
              </button>
            )}
            {work ? (
              <div className="row gap-0.5 bg-secondary p-1 rounded-lg">
                <button className="navbutton" data-active={tab === 'keys'} onClick={() => go('keys')}>
                  <KeyRound size={15} />
                  关键词
                </button>
                <button
                  className="navbutton"
                  data-active={tab === 'ratings'}
                  onClick={() => go('ratings')}
                >
                  <Star size={15} />
                  评分
                </button>
              </div>
            ) : (
              <Button variant="ghost" onClick={() => go('keys')}>
                <ChevronBack />
                {app.name}
              </Button>
            )}
            {tab !== 'settings' && (
              <Country
                value={country}
                counts={counts}
                onChange={(c) => {
                  setCountry(c)
                  if (app.demo && c !== 'us' && work) go('reverse')
                }}
              />
            )}
            <div className="ml-auto row max-sm:gap-1 max-sm:flex-wrap">
              {tab === 'keys' && (
                <>
                  <Tool
                    title="刷新全部活跃关键词"
                    icon={RefreshCw}
                    disabled={!!busy}
                    onClick={() => update(rows)}
                  />
                  <Button onClick={() => open('add')}>
                    <Plus />
                    添加关键词
                  </Button>
                  <Button
                    className="bg-[#fff5e6] text-[#a64a00] border border-[#ffd9a4] hover:bg-orange-100 shadow-xs"
                    onClick={() =>
                      app.app_id > 0
                        ? go('reverse', { auto: true })
                        : go('probe', {
                            auto: true,
                            seed: app.demo ? 'habit' : rows[0]?.term || app.name,
                          })
                    }
                  >
                    <Lightbulb className="text-orange-600" />
                    关键词推荐
                  </Button>
                  <Tool icon={Tags} title="管理标签" onClick={() => open('tags')} />
                </>
              )}
              <Menu
                items={[
                  [app.demo ? '添加我的应用' : '添加应用', () => open('app')],
                  !app.demo && ['导入 / 导出 CSV', () => open('csv')],
                  ['热度导入与备份', () => go('settings')],
                  ['MCP 设置', () => go('settings')],
                ]}
              >
                <Button variant="outline" size="icon" aria-label="更多操作">
                  <MoreHorizontal />
                </Button>
              </Menu>
            </div>
          </header>
          {busy && (
            <div role="status" className="spread px-5 py-1 text-primary text-xs bg-violet-50">
              <span className="truncate">{busy}</span>
              <Button size="xs" variant="ghost" onClick={() => (stop.current = true)}>
                停止后续查询
              </Button>
            </div>
          )}
          {app.demo && work && (
            <div className="spread text-xs text-[#5f547c] bg-[#f8f7ff] px-5 py-2 border-b border-violet-100">
              <span>当前为示例数据，未写入你的数据库。</span>
              <button className="action shrink-0" onClick={() => open('app')}>
                添加我的应用 →
              </button>
            </div>
          )}
          {tab === 'keys' ? (
            <Keywords key={app.id} />
          ) : tab === 'ratings' ? (
            <Ratings key={app.id} />
          ) : tab === 'settings' ? (
            <Settings />
          ) : tab === 'local' ? (
            <Locales />
          ) : (
            <Research key={tab + JSON.stringify(request) + app.id + country} />
          )}
        </main>
      </div>
      {modal && <Details key={modal.type} />}
    </Context.Provider>
  )
}
function ChevronBack() {
  return <span>←</span>
}
createRoot(document.getElementById('root')).render(
  <TooltipProvider delayDuration={300}>
    <Desk />
    <Toaster position="bottom-center" richColors closeButton />
  </TooltipProvider>,
)
