import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Plus, Trash2, Loader2, Search, FlaskConical } from 'lucide-react'
import { toast } from 'sonner'
import { Modal, Tool, Icon, Country, SearchBox, Status, useRequest, useDesk } from './common'
import { api, query, platforms, split, toggle, icons, appleId, time } from './data'
import { Plot } from './Panels'
function NewApp() {
  const { modal, choose, close, saveApp, run, apps, add, country } = useDesk()
  const old = modal.type === 'editApp'
  const [store, change] = useState(country),
    [platform, setPlatform] = useState('ios'),
    [term, set] = useState(''),
    [list, results] = useState(null),
    [pending, wait] = useState(false),
    [name, rename] = useState(modal.item?.name || ''),
    [folder, group] = useState(modal.item?.folder || '')
  async function search(e) {
    e.preventDefault()
    wait(true)
    const id = appleId(term)
    await run(async () =>
      results(
        id
          ? [await api('lookup/' + id + '?country=' + store)]
          : await api(
              'apps/search/' +
                encodeURIComponent(term.trim()) +
                '?' +
                query({ country: store, platform }),
            ),
      ),
    )
    wait(false)
  }
  async function create(a) {
    wait(true)
    await run(async () => {
      let app = a && apps.find((x) => x.app_id === a.app_id)
      if (!app) {
        const input = { platform, country: store }
        const r = a ? await api('apps', { ...a, ...input }) : await api('temporary', { ...input, name })
        app = { ...input, ...r }
      }
      if (modal.terms?.length) await add(modal.terms, modal.countries || [store], app)
      else choose(app)
    })
    wait(false)
  }
  if (old)
    return (
      <Modal title="编辑应用">
        <label>
          名称
          <Input value={name} onChange={(e) => rename(e.target.value)} />
        </label>
        <label>
          文件夹
          <Input
            className="mt-1"
            value={folder}
            placeholder="留空移回未分类"
            onChange={(e) => group(e.target.value)}
          />
        </label>
        <Button
          disabled={!name.trim()}
          onClick={() => saveApp(modal.item, { name: name.trim(), folder })}
        >
          保存
        </Button>
      </Modal>
    )
  return (
    <Modal
      title="添加我的应用"
      desc={
        modal.terms?.length
          ? '选择一个应用来追踪这 ' + modal.terms.length + ' 个关键词。'
          : '搜索已发布的应用，或新建临时应用做市场研究。'
      }
    >
      <div className="row">
        <Country
          value={store}
          onChange={(v) => {
            change(v)
            results(null)
          }}
        />
        <select
          aria-label="平台"
          className="field"
          value={platform}
          onChange={(e) => {
            setPlatform(e.target.value)
            results(null)
          }}
        >
          {Object.entries(platforms).map(([k, t]) => (
            <option key={k} value={k}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <form className="row" onSubmit={search}>
        <Input
          placeholder="应用名称、App Store 链接或数字 ID"
          value={term}
          onChange={(e) => set(e.target.value)}
        />
        <Button disabled={!term.trim() || pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Search />}搜索
        </Button>
      </form>
      {list && (
        <div className="max-h-64 overflow-auto divide-y">
          {!list.length && <p className="hint">此商店没有匹配结果。</p>}
          {list.map((a) => (
            <button disabled={pending} className="side" key={a.app_id} onClick={() => create(a)}>
              <Icon item={a} size={36} />
              <div className="min-w-0 flex-1">
                <h3 className="truncate">{a.name}</h3>
                <small>
                  {a.developer} · {a.app_id}
                </small>
              </div>
              <Plus size={16} />
            </button>
          ))}
        </div>
      )}
      <div className="border-t pt-4 space-y-2">
        <h3 className="row">
          <FlaskConical size={16} />
          应用尚未上架？
        </h3>
        <div className="row">
          <Input
            placeholder="临时应用名称（可选）"
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
          <Button disabled={pending} variant="outline" onClick={() => create(null)}>
            创建临时应用
          </Button>
        </div>
        <p className="hint">临时应用支持研究与提词，可在上架后复制到正式应用。</p>
      </div>
      <details>
        <summary className="cursor-pointer text-sm">手动录入</summary>
        <p className="hint">在上方搜索框输入数字 ID，在名称框填写应用名。</p>
        <Button
          disabled={!appleId(term) || !name.trim() || pending}
          onClick={() => create({ name, app_id: appleId(term) })}
        >
          手动添加
        </Button>
      </details>
    </Modal>
  )
}
function Add() {
  const { app, apps, modal, stores, country, open, add, run, refresh, close, busy } = useDesk()
  const copy = modal.type === 'copy',
    migrate = copy && !modal.items
  const choices = apps.filter((a) => !migrate || a.app_id > 0)
  const [text, set] = useState(''),
    [ids, pick] = useState(copy ? [] : [country]),
    [q, search] = useState(''),
    [dest, to] = useState(choices[0]?.id)
  const options = stores
    .filter((s) => (s.code + s.name).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(b.code === country) - Number(a.code === country))
  const terms = modal.items?.map((k) => k.term) || split(text)
  const submit = () =>
    run(async () => {
      if (app.demo) return open('app', { terms, countries: ids })
      if (!copy) return add(terms, ids)
      const r = await api('apps/' + dest + '/batch', {
        source: modal.from.id,
        ids: modal.items?.map((k) => k.id) || [],
        countries: ids,
      })
      refresh()
      close()
      toast.success('新增 ' + r.added + '，跳过 ' + r.skipped + ' 个重复项')
    })
  return (
    <Modal
      title={copy ? (migrate ? '迁移到正式应用' : '复制到应用或商店') : '添加关键词'}
      desc={
        migrate
          ? '保留原词、标签、商店和备注，源应用不变。'
          : app.demo
            ? '下一步会让你选择或创建自己的应用，示例不会被修改。'
            : '按商店去重，支持逗号或换行分隔。'
      }
    >
      {copy && !app.demo && (
        <select
          aria-label="目标应用"
          className="field w-full"
          value={dest}
          onChange={(e) => to(+e.target.value)}
        >
          {choices.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      )}
      {!copy && (
        <Textarea
          autoFocus
          value={text}
          onChange={(e) => set(e.target.value)}
          placeholder="habit tracker, daily habits, goal tracker"
        />
      )}
      {!migrate && (
        <>
          <div className="spread">
            <SearchBox value={q} set={search} placeholder="筛选商店" />
            <button className="action" onClick={() => pick(options.map((s) => s.code))}>
              全选
            </button>
            <button onClick={() => pick([])}>清空</button>
          </div>
          <div className="grid grid-cols-2 gap-2 max-h-48 overflow-auto">
            {options.map((s) => (
              <label className="row text-[13px]" key={s.code}>
                <Checkbox
                  checked={ids.includes(s.code)}
                  onCheckedChange={() => pick(toggle(ids, s.code))}
                />
                {s.code.toUpperCase()} · {s.name}
              </label>
            ))}
          </div>
        </>
      )}
      <div className="spread">
        <small>{!migrate && terms.length + ' 个词 × ' + ids.length + ' 个商店'}</small>
        {migrate && !choices.length ? (
          <Button onClick={() => open('app')}>先添加正式应用</Button>
        ) : (
          <Button disabled={!!busy || (!migrate && (!terms.length || !ids.length))} onClick={submit}>
            {app.demo ? '下一步' : copy ? '确认复制' : '添加并查询'}
          </Button>
        )}
      </div>
    </Modal>
  )
}
function TagLine({ t }) {
  const { run, refresh } = useDesk()
  const [name, set] = useState(t?.name || ''),
    [color, paint] = useState(t?.color || '#6754ed')
  function save(e) {
    e.preventDefault()
    run(async () => {
      await api(t ? 'tags/' + t.id : 'tags', { name, color }, t ? 'PUT' : 'POST')
      if (!t) set('')
      refresh()
      toast.success('已保存')
    })
  }
  return (
    <form className="row" onSubmit={save}>
      <input type="color" value={color} aria-label="颜色" onChange={(e) => paint(e.target.value)} />
      <Input
        required
        maxLength={80}
        placeholder="标签名"
        value={name}
        onChange={(e) => set(e.target.value)}
      />
      <Button disabled={!name.trim()} variant={t ? 'outline' : 'default'}>
        {t ? '保存' : '创建'}
      </Button>
      {t && (
        <Tool
          type="button"
          icon={Trash2}
          title="删除标签"
          onClick={() =>
            confirm('删除标签并保留关键词？') &&
            run(async () => {
              await api('tags/' + t.id, undefined, 'DELETE')
              refresh()
            })
          }
        />
      )}
    </form>
  )
}
function Editor() {
  const {
    tags,
    app,
    modal: { k },
    run,
    refresh,
    close,
    open,
  } = useDesk()
  const [text, set] = useState(k?.note || ''),
    [ids, pick] = useState(k?.tags.map((t) => t.id) || [])
  if (app.demo)
    return (
      <Modal title="编辑自己的研究数据" desc="示例为只读，添加应用后可以编辑备注和标签。">
        <Button onClick={() => open('app')}>添加我的应用</Button>
      </Modal>
    )
  if (!k)
    return (
      <Modal title="关键词标签">
        <TagLine />
        {tags.map((t) => (
          <TagLine t={t} key={t.id} />
        ))}
      </Modal>
    )
  return (
    <Modal title={k.term + ' · ' + k.country.toUpperCase()}>
      <Textarea
        value={text}
        placeholder="填写备注或译文"
        maxLength={2000}
        onChange={(e) => set(e.target.value)}
      />
      <div className="row flex-wrap">
        {tags.map((t) => (
          <label className="row" key={t.id}>
            <Checkbox checked={ids.includes(t.id)} onCheckedChange={() => pick(toggle(ids, t.id))} />
            {t.name}
          </label>
        ))}
        <button className="action" onClick={() => open('tags')}>
          管理标签
        </button>
      </div>
      <Button
        onClick={() =>
          run(async () => {
            await api('keywords/' + k.id, { note: text, tag_ids: ids }, 'PATCH')
            refresh()
            close()
          })
        }
      >
        保存
      </Button>
    </Modal>
  )
}
function Ranking() {
  const {
    app,
    modal: { k },
    go,
    setCountry,
  } = useDesk()
  const [lang, set] = useState(''),
    [rev, bump] = useState(0),
    [q, search] = useState('')
  const result = useRequest(
    async () =>
      k.leaders?.[0]?.glyph != null
        ? {
            apps: [
              ...k.leaders,
              ...Array.from({ length: k.total }, (_, i) => ({
                glyph: (i % 17) + 1,
                name: i < 17 ? icons[i + 1] : '示例应用 ' + (i + 1),
              })).filter((a, i) => i >= 17 || !k.leaders.some((x) => x.glyph === a.glyph)),
            ]
              .slice(0, k.total)
              .map((a, i) => ({
                ...(i + 1 === k.current_rank ? { name: icons[0], glyph: 0 } : a),
                rank: i + 1,
                rating: 4.86 - i * 0.04,
                rating_count: 49862 - i * 1000,
                genre: '效率',
              })),
            difficulty: k.difficulty,
          }
        : api(
            'keyword-insights?' +
              query({
                term: k.term,
                country: k.country,
                platform: app.platform,
                lang,
                refresh: rev > 0,
              }),
          ),
    [lang, rev, k.term, k.country],
  )
  const data = result.data,
    demo = data?.apps?.[0]?.glyph != null
  function more(target) {
    setCountry(k.country)
    go('reverse', {
      target,
      seed: target ? '' : k.term,
      mode: target ? 'reverse' : 'extract',
      auto: true,
    })
  }
  return (
    <Modal
      wide
      title={'搜索榜单 · ' + k.term}
      desc={k.country.toUpperCase() + ' · ' + (demo ? '示例榜单' : time(data?.checked))}
    >
      <div className="row flex-wrap">
        <SearchBox value={q} set={search} placeholder="查找榜单应用" />
        {!demo && (
          <>
            <select
              aria-label="榜单语言"
              className="field"
              value={lang}
              onChange={(e) => set(e.target.value)}
            >
              <option value="">默认语言</option>
              <option value="en_us">English</option>
              <option value="ja_jp">日本語</option>
            </select>
            <Button variant="outline" onClick={() => bump(rev + 1)}>
              刷新榜单
            </Button>
          </>
        )}
        <Button onClick={() => more()}>{demo ? '获取实时竞品词' : '提取竞品词'}</Button>
        <Button
          variant="outline"
          onClick={() => {
            setCountry(k.country)
            go('verify', { seed: k.term, auto: true })
          }}
        >
          分析评价
        </Button>
      </div>
      <Status {...result} />
      {data && (
        <div className="overflow-auto max-h-[56vh]">
          <table className="gridtable">
            <thead>
              <tr>
                {['排名', '应用名称', '评分', '评分数', '分类', ''].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.apps
                .filter((a) => a.name.toLowerCase().includes(q.toLowerCase()))
                .map((a) => (
                  <tr key={a.rank}>
                    <td>{a.rank}</td>
                    <td>
                      <div className="row">
                        <Icon item={a} size={30} />
                        {demo ? (
                          a.name
                        ) : (
                          <a
                            className="action"
                            href={'https://apps.apple.com/' + k.country + '/app/id' + a.app_id}
                            target="_blank"
                            rel="noopener"
                          >
                            {a.name} ↗
                          </a>
                        )}
                      </div>
                    </td>
                    <td>{a.rating?.toFixed(2) || '—'}</td>
                    <td>{a.rating_count?.toLocaleString() ?? '—'}</td>
                    <td>{a.genre}</td>
                    <td>
                      {!demo && (
                        <button className="action" onClick={() => more(a.app_id)}>
                          反查关键词
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  )
}
function History() {
  const {
    app,
    modal: { k },
  } = useDesk()
  const [days, set] = useState(localStorage.rankDays || '30')
  const r = useRequest(async () => {
    if (app.demo)
      return k.spark
        .slice(-Number(days))
        .map((rank, i, a) => ({
          date: new Date(Date.now() - (a.length - i - 1) * 86400000).toISOString().slice(0, 10),
          rank,
        }))
    const { data } = await api('rankings/keywords/' + k.id + '/trend?days=' + days)
    if (!data.length) return []
    const map = new Map(data.map((d) => [d.date, d.rank]))
    const full = []
    for (let n = Date.parse(data[0].date); n <= Date.now(); n += 86400000) {
      const date = new Date(n).toISOString().slice(0, 10)
      full.push({ date, rank: map.get(date) })
    }
    return full
  }, [days])
  const vals = r.data?.map((d) => d.rank).filter(Boolean) || []
  return (
    <Modal
      wide
      title={k.term + ' · 排名趋势'}
      desc={app.demo ? '示例数据，仅展示近 30 天' : '断线代表未检查，出榜日期单独标记。'}
    >
      <div className="spread">
        <select
          className="field"
          value={days}
          onChange={(e) => {
            localStorage.rankDays = e.target.value
            set(e.target.value)
          }}
        >
          {[7, 30, 90, 365, 3650].map((n) => (
            <option key={n} value={n}>
              近 {n} 天
            </option>
          ))}
        </select>
        <span>
          {vals.length
            ? '最高 #' +
              Math.min(...vals) +
              ' · 平均 ' +
              (vals.reduce((a, b) => a + b) / vals.length).toFixed(1)
            : '暂无上榜记录'}
        </span>
      </div>
      <Status {...r} />
      {r.data?.length > 0 && (
        <Plot
          rank
          labels={r.data.map((d) => d.date)}
          data={r.data.map((d) => (d.rank === null ? 201 : (d.rank ?? null)))}
          title="搜索排名"
        />
      )}
    </Modal>
  )
}
function Csv() {
  const { app, apps, run, refresh, close, country } = useDesk()
  const [dest, to] = useState(app.id),
    [file, set] = useState(),
    [override, change] = useState(false),
    [preview, show] = useState()
  async function submit(pre) {
    await run(async () => {
      const r = await api(
        'apps/' + dest + '/keywords/import?' + query({ preview: pre, country: override ? country : '' }),
        await file.text(),
      )
      if (pre) show(r)
      else {
        toast.success('导入 ' + r.added + ' 个关键词')
        close()
        refresh()
      }
    })
  }
  const path = '/api/apps/' + app.id + '/keywords.csv'
  return (
    <Modal title="导入与导出" desc="UTF-8 CSV 必填 keyword 列，可带 store、note、tags、active。">
      <div className="row">
        <a className="action" href={path}>
          导出全部商店
        </a>{' '}
        ·{' '}
        <a className="action" href={path + '?country=' + country}>
          导出当前商店
        </a>
      </div>
      <Input
        type="file"
        accept=".csv"
        onChange={(e) => {
          set(e.target.files[0])
          show(null)
        }}
      />
      <select
        className="field"
        value={dest}
        onChange={(e) => {
          to(e.target.value)
          show(null)
        }}
      >
        {apps.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <label className="row">
        <Checkbox
          checked={override}
          onCheckedChange={(v) => {
            change(v)
            show(null)
          }}
        />
        统一改为 {country.toUpperCase()} 区
      </label>
      {preview && (
        <div>
          <h3>
            可导入 {preview.added} 项，跳过 {preview.skipped} 项
          </h3>
          <div className="overflow-auto max-h-44">
            {preview.preview.map((r, i) => (
              <p key={i}>
                {r.country.toUpperCase()} · {r.term}
              </p>
            ))}
          </div>
        </div>
      )}
      <Button disabled={!file} onClick={() => submit(true)}>
        预览
      </Button>{' '}
      <Button disabled={!preview?.added} onClick={() => submit(false)}>
        确认导入
      </Button>
    </Modal>
  )
}
function Share() {
  const {
    app,
    modal: { items },
  } = useDesk()
  const [dark, change] = useState(false)
  function download() {
    const c = document.createElement('canvas')
    c.width = 1120
    c.height = 164 + Math.min(20, items.length) * 48
    const ctx = c.getContext('2d')
    ctx.fillStyle = dark ? '#191a30' : '#faf9ff'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = dark ? '#cdc4ff' : '#6044e8'
    ctx.font = 'bold 32px sans-serif'
    ctx.fillText(app.name + (app.demo ? ' · 示例' : ''), 44, 60, 780)
    ctx.fillText('TideSonar', 880, 60)
    ctx.font = '22px sans-serif'
    ctx.fillStyle = dark ? 'white' : '#242536'
    ;[
      ['关键词', '商店', '排名', '热度', '难度'],
      ...items
        .slice(0, 20)
        .map((k) => [k.term, k.country.toUpperCase(), k.current_rank, k.popularity, k.difficulty]),
    ].forEach((row, i) =>
      row.forEach((v, j) =>
        ctx.fillText(v ?? '—', [44, 570, 700, 830, 960][j], 118 + i * 48, j ? 120 : 510),
      ),
    )
    const link = document.createElement('a')
    link.download = 'TideSonar.png'
    link.href = c.toDataURL()
    link.click()
  }
  return (
    <Modal title="分享关键词" desc="最多展示前 20 个词，仅下载到本机。">
      <label className="row">
        <Checkbox checked={dark} onCheckedChange={change} />
        深色背景
      </label>
      <Button onClick={download}>下载 PNG</Button>
    </Modal>
  )
}
export function Details() {
  const { modal } = useDesk()
  const Component = {
    app: NewApp,
    editApp: NewApp,
    add: Add,
    copy: Add,
    tags: Editor,
    note: Editor,
    rank: Ranking,
    history: History,
    csv: Csv,
    share: Share,
  }[modal.type]
  return <Component />
}
