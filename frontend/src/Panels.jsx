import React, { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Progress } from '@/components/ui/progress'
import { Download, RefreshCw } from 'lucide-react'
import { Page, useDesk, Status, Copy, Country, SearchBox } from './common'
import { api, signed, ratingData, compare } from './data'

export function Plot({ rank = false, labels, data, title }) {
  const ref = useRef(null)
  useEffect(() => {
    let chart,
      active = true
    import('chart.js/auto').then(({ default: Chart }) => {
      if (!active) return
      const ctx = ref.current.getContext('2d'),
        g = ctx.createLinearGradient(0, 0, 0, 250)
      g.addColorStop(0, '#6446ee38')
      g.addColorStop(1, '#6446ee03')
      chart = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: title,
              data,
              pointRadius: data.map((v) => (rank && v === 201 ? 4 : data.length > 60 ? 1 : 3)),
              pointBackgroundColor: data.map((v) => (rank && v === 201 ? '#d43253' : '#6748e4')),
              borderWidth: 2,
              borderColor: '#6748e4',
              backgroundColor: g,
              fill: 'start',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: { intersect: false, mode: 'index' },
          scales: {
            x: { ticks: { maxTicksLimit: 9 }, grid: { display: false } },
            y: {
              reverse: rank,
              min: rank ? 1 : undefined,
              ticks: { precision: rank ? 0 : 2, callback: (v) => (rank && v === 201 ? '出榜' : v) },
              grid: { color: '#eef0f6' },
            },
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: { label: (c) => title + ' · ' + (rank && c.raw === 201 ? '出榜' : c.raw) },
            },
          },
        },
      })
    })
    return () => {
      active = false
      chart?.destroy()
    }
  }, [rank, labels, data, title])
  return (
    <div className="h-64 relative">
      <canvas ref={ref} aria-label={title} />
    </div>
  )
}
const sampleHistory = () =>
  Array.from({ length: 30 }, (_, i) =>
    ['us', 'cn', 'gb', 'jp', 'de', 'ca'].map((country, j) => ({
      country,
      day: new Date(Date.now() - (29 - i) * 86400000).toISOString().slice(0, 10),
      average: 4.8 - j * 0.08 + i * 0.002 + 0.012 * Math.cos(i / 3 + j),
      count: Math.round((11856 + i * 38 + 20 * Math.cos(i)) / (j + 1)),
    })),
  ).flat()
function RecentReviews({ app, country }) {
  const [stars, select] = useState(0),
    [q, set] = useState(''),
    [state, update] = useState({})
  const list = state.list || []
  const filtered = list.filter(
    (r) => (!stars || r.rating === stars) && (r.title + r.body).toLowerCase().includes(q.toLowerCase()),
  )
  async function load() {
    update({ loading: true })
    try {
      update({ list: await api('apps/' + app.id + '/reviews?country=' + country) })
    } catch (e) {
      update({ error: e.message })
    }
  }
  return (
    <section className="panel">
      <div className="spread flex-wrap">
        <div>
          <h3>近期评论 · {country.toUpperCase()}</h3>
          <p className="hint">星级分布仅统计该商店最新一页公开文字评论。</p>
        </div>
        <Button variant="outline" disabled={state.loading} onClick={load}>
          读取评论
        </Button>
      </div>
      <Status {...state} />
      {state.list && (
        <>
          <div className="row flex-wrap">
            <SearchBox value={q} set={set} placeholder="搜索评论" />
            {[0, 5, 4, 3, 2, 1].map((s) => (
              <Button
                size="sm"
                key={s}
                variant={s === stars ? 'default' : 'outline'}
                onClick={() => select(s)}
              >
                {s ? s + ' 星' : '全部'} · {s ? list.filter((r) => r.rating === s).length : list.length}
              </Button>
            ))}
          </div>
          <div className="max-h-80 overflow-auto divide-y">
            {!filtered.length && <p className="hint">暂无匹配的评论。</p>}
            {filtered.map((r, i) => (
              <article key={i} className="py-3 space-y-1">
                <h3>
                  <span className="text-amber-700">{'★'.repeat(r.rating)}</span> {r.title}{' '}
                  <small>{r.date}</small>
                </h3>
                <p className="max-w-prose leading-6 break-words">{r.body}</p>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
export function Ratings() {
  const { app, country, open, run, stores } = useDesk()
  const [result, update] = useState({ history: app.demo ? sampleHistory() : [] }),
    [area, choose] = useState(''),
    [start, from] = useState(''),
    [end, to] = useState(''),
    [field, set] = useState('count'),
    [rev, bump] = useState(0),
    [sort, order] = useState(['count', -1])
  const base = 'apps/' + app.id + '/ratings'
  useEffect(() => {
    if (app.app_id <= 0) return
    let active = true,
      timer
    async function load() {
      try {
        const r = await api(base)
        if (!active) return
        update(r)
        if (r.job?.running) timer = setTimeout(load, 1800)
      } catch (e) {
        if (active) update((s) => ({ ...s, error: e.message }))
      }
    }
    load()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [rev])
  const { job, history } = result
  const errors = Object.keys(job?.errors || {})
  const { days, latest, net } = ratingData(history, area, start, end)
  const last = days.at(-1)
  const scan = (countries, stop = false) =>
    run(async () => {
      await api(base + '?stop=' + stop, countries)
      bump((n) => n + 1)
    })
  const fields = { count: '评分总数', average: '加权平均分', diff: '评分净变化' }
  if (app.app_id < 0)
    return (
      <Page title="评分趋势" sub="临时应用尚未上架，无法查询评分。">
        <Button onClick={() => open('app')}>添加已上架应用</Button>
      </Page>
    )
  return (
    <Page
      title="评分趋势"
      sub={app.name + ' · 按日保存每个商店的最新快照，跨区汇总沿用各区最后一次观测值。'}
      actions={
        app.demo ? (
          <Button onClick={() => open('app')}>追踪我的应用</Button>
        ) : (
          <div className="row flex-wrap">
            {job?.running ? (
              <Button variant="outline" disabled={job.stop} onClick={() => scan([], true)}>
                停止更新
              </Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => scan([country])}>
                  <RefreshCw />
                  更新 {country.toUpperCase()} 区
                </Button>
                <Button onClick={() => scan([])}>更新全球评分</Button>
              </>
            )}
          </div>
        )
      }
    >
      <Status {...result} />
      {job && (
        <div className="panel">
          <div className="spread flex-wrap">
            <span>
              {job.running ? '正在更新' : job.stop ? '已停止' : '更新结束'} · {job.done} / {job.total}{' '}
              个商店 · 已保存 {job.saved} · 不可用 {job.unavailable.length} · 失败 {errors.length}
            </span>
            {!!errors.length && !job.running && (
              <Button variant="outline" onClick={() => scan(errors)}>
                重试失败项
              </Button>
            )}
          </div>
          <Progress aria-label="评分更新进度" value={(100 * job.done) / job.total} />
          {(!!errors.length || !!job.unavailable.length) && (
            <details>
              <summary>查看详情</summary>
              <p className="hint break-words">不可用 {job.unavailable.join(' · ')}</p>
              {errors.map((c) => (
                <p key={c}>
                  {c} · {job.errors[c]}
                </p>
              ))}
            </details>
          )}
        </div>
      )}
      <div className="row flex-wrap">
        <Country all value={area} onChange={choose} />
        <input
          aria-label="开始日期"
          type="date"
          className="field"
          value={start}
          max={end}
          onChange={(e) => from(e.target.value)}
        />
        至
        <input
          aria-label="结束日期"
          type="date"
          className="field"
          value={end}
          min={start}
          onChange={(e) => to(e.target.value)}
        />
        <Button
          variant="ghost"
          onClick={() => {
            choose('')
            from('')
            to('')
          }}
        >
          重置
        </Button>
      </div>
      {last ? (
        <>
          <div className="panel">
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(fields).map(([key, name]) => (
                <button
                  key={key}
                  onClick={() => set(key)}
                  className={
                    'p-3 rounded-lg text-left ' +
                    (field === key ? 'bg-violet-50 text-primary' : 'hover:bg-muted')
                  }
                >
                  <small>{name}</small>
                  <div className="text-base sm:text-2xl font-semibold">
                    {key === 'diff'
                      ? days.some((d) => d.diff != null)
                        ? signed(net)
                        : '—'
                      : key === 'count'
                        ? last.count.toLocaleString()
                        : last.average?.toFixed(3) || '—'}
                  </div>
                </button>
              ))}
            </div>
            <Plot
              title={fields[field]}
              labels={days.map((d) => d.day)}
              data={days.map((d) =>
                field === 'average' && d.average != null ? +d.average.toFixed(3) : d[field],
              )}
            />
            <p className="hint">净变化按同一商店两次采集的差值计算。首次采集作为基线。</p>
          </div>
          <div className="overflow-auto border rounded-xl">
            <table className="gridtable">
              <thead>
                <tr>
                  {Object.entries({
                    country: '商店',
                    count: '评分数',
                    diff: '上次以来',
                    average: '平均分',
                    change: '分数变化',
                    day: '最后采集',
                  }).map(([k, name]) => (
                    <th key={k}>
                      <button onClick={() => order([k, sort[0] === k ? -sort[1] : -1])}>
                        {name} {sort[0] === k ? (sort[1] > 0 ? '↑' : '↓') : ''}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {compare(latest, ...sort).map((r) => (
                  <tr key={r.country}>
                    <td>
                      <button className="action" onClick={() => choose(r.country)}>
                        {stores.find((s) => s.code === r.country)?.name} · {r.country.toUpperCase()}
                      </button>
                    </td>
                    <td>{r.count.toLocaleString()}</td>
                    <td>{signed(r.diff)}</td>
                    <td>{r.average?.toFixed(3) ?? '—'}</td>
                    <td>{signed(r.change)}</td>
                    <td>{r.day}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="hint">此范围还没有评分记录。更新商店后即可查看，连续采集两天后可比较变化。</p>
      )}
      {!app.demo && <RecentReviews key={country} app={app} country={country} />}
      {!app.demo && !!history.length && (
        <Button
          variant="ghost"
          className="text-destructive"
          disabled={job?.running}
          onClick={() =>
            confirm('永久清空此应用所有商店的评分历史？') &&
            run(async () => {
              await api(base + '?confirm=true', undefined, 'DELETE')
              bump((n) => n + 1)
            })
          }
        >
          清空评分历史
        </Button>
      )}
    </Page>
  )
}

export function Locales() {
  const { settings, stores, country, setCountry, run, go } = useDesk()
  const [q, set] = useState(''),
    [text, type] = useState(''),
    [lang, change] = useState(localStorage.translateLang || 'ZH'),
    [result, show] = useState(''),
    [hover, toggle] = useState(!!localStorage.translateHover),
    [byLang, group] = useState(false)
  const list = stores.filter((s) =>
    [s.name, s.code, s.primary, ...s.secondary].join(' ').toLowerCase().includes(q.toLowerCase()),
  )
  const languages = new Map()
  list.forEach((s) =>
    [s.primary, ...s.secondary]
      .filter(Boolean)
      .forEach((l) => languages.set(l, [...(languages.get(l) || []), s.name])),
  )
  return (
    <Page
      title="商店与翻译"
      sub={stores.length + ' 个商店 · ' + stores.filter((s) => s.front).length + ' 个支持搜索联想'}
    >
      <div className="panel">
        <div className="spread flex-wrap">
          <h3>关键词翻译 · DeepL</h3>
          <label className="row text-xs">
            <Switch
              disabled={!settings.deepl}
              checked={hover}
              onCheckedChange={(v) => {
                toggle(v)
                if (v) localStorage.translateHover = 1
                else localStorage.removeItem('translateHover')
              }}
            />
            悬停翻译关键词
          </label>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Textarea
            placeholder="每行输入一个关键词"
            value={text}
            maxLength={5000}
            onChange={(e) => type(e.target.value)}
          />
          <Textarea readOnly value={result} placeholder="译文" />
        </div>
        <div className="row flex-wrap">
          <select
            className="field"
            value={lang}
            onChange={(e) => {
              localStorage.translateLang = e.target.value
              change(e.target.value)
              show('')
            }}
          >
            {Object.entries({
              ZH: '简体中文',
              'ZH-HANT': '繁体中文',
              'EN-US': '英语（美国）',
              'EN-GB': '英语（英国）',
              JA: '日语',
              KO: '韩语',
              FR: '法语',
              DE: '德语',
              IT: '意大利语',
              ES: '西班牙语',
              'PT-BR': '葡萄牙语',
              RU: '俄语',
              NL: '荷兰语',
              PL: '波兰语',
              TR: '土耳其语',
              ID: '印尼语',
              AR: '阿拉伯语',
            }).map(([k, l]) => (
              <option value={k} key={k}>
                {l}
              </option>
            ))}
          </select>
          <Button
            disabled={!settings.deepl || !text.trim()}
            onClick={() =>
              run(async () =>
                show((await api('translate', { text, target_lang: lang })).translations[0].text),
              )
            }
          >
            翻译
          </Button>
          {result && <Copy text={result} />}
          <small>
            {settings.deepl
              ? '翻译时会将原文发送给 DeepL。'
              : '请设置环境变量 DEEPL_API_KEY 并重启声呐。'}
          </small>
        </div>
      </div>
      <div className="spread flex-wrap">
        <SearchBox value={q} set={set} placeholder="按商店、代码或语言搜索" />
        <label className="row">
          <Switch checked={byLang} onCheckedChange={group} />
          按语言汇总
        </label>
      </div>
      <div className="overflow-auto border rounded-xl">
        {byLang ? (
          <div className="divide-y">
            {[...languages]
              .sort((a, b) => b[1].length - a[1].length)
              .map(([l, n]) => (
                <div className="p-4" key={l}>
                  <h3>
                    {l} · {n.length} 区
                  </h3>
                  <p className="hint">{n.join('、')}</p>
                </div>
              ))}
          </div>
        ) : (
          <table className="gridtable">
            <thead>
              <tr>
                <th>商店</th>
                <th>主要语言</th>
                <th>其他语言</th>
                <th>搜索联想</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.code} data-active={country === s.code}>
                  <td>
                    <button
                      className="action"
                      onClick={() => {
                        setCountry(s.code)
                        go('reverse')
                      }}
                    >
                      {s.code.toUpperCase()} · {s.name}
                    </button>
                  </td>
                  <td>{s.primary}</td>
                  <td>{s.secondary.join(' · ') || '—'}</td>
                  <td>
                    {s.front ? (
                      <button
                        className="action"
                        onClick={() => {
                          setCountry(s.code)
                          go('probe')
                        }}
                      >
                        挖掘关键词 →
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  )
}

function Upload({ restore = false }) {
  const { run, refresh } = useDesk()
  const [file, set] = useState()
  const submit = () =>
    run(async () => {
      const r = await api(restore ? 'restore' : 'popularity/import', await file.text())
      toast.success(restore ? '已恢复备份' : '已导入 ' + r.added + ' 条热度记录')
      refresh()
    })
  return (
    <div className="row">
      <Input type="file" accept={restore ? '.json' : '.csv'} onChange={(e) => set(e.target.files[0])} />
      <Button disabled={!file} onClick={submit} variant="outline">
        {restore ? '恢复备份' : '导入热度'}
      </Button>
    </div>
  )
}
export function Settings() {
  const { run, settings, refresh } = useDesk()
  const [times, change] = useState(settings.times)
  const address = location.origin + '/mcp'
  return (
    <Page title="数据与设置" sub="数据保存在本机 SQLite 数据库。自动采集需要保持本机服务运行。">
      <div className="grid xl:grid-cols-2 gap-5">
        <section className="panel">
          <div className="spread">
            <h3>TideSonar MCP 服务</h3>
            <Switch
              aria-label="启用 MCP 服务"
              checked={settings.mcp}
              onCheckedChange={(v) =>
                run(async () => {
                  await api('settings/mcp?enabled=' + v, {})
                  refresh()
                })
              }
            />
          </div>
          <p className="hint">
            允许本机 AI 工具通过 Streamable HTTP 读写声呐数据。当前{settings.mcp ? '已开启' : '已关闭'}
            ，重启后按 TIDESONAR_MCP 配置生效。
          </p>
          <div className="spread bg-muted p-2 rounded-lg">
            <code className="break-all">{address}</code>
            <Copy text={address} />
          </div>
          <details>
            <summary className="cursor-pointer text-primary">{settings.tools.length} 个可用工具</summary>
            <div className="row flex-wrap mt-2">
              {settings.tools.map((t) => (
                <code key={t} className="mini">
                  {t}
                </code>
              ))}
            </div>
          </details>
        </section>
        <section className="panel">
          <h3>每日自动更新</h3>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              run(async () => {
                await api('settings/schedule', times, 'PUT')
                refresh()
                toast.success('更新时间已保存')
              })
            }}
          >
            {Object.entries({ keywords: '关键词排名', ratings: '应用评分' }).map(([key, title]) => (
              <label key={key} className="spread">
                {title}
                <input
                  className="field"
                  required
                  type="time"
                  value={times[key]}
                  onChange={(e) => change({ ...times, [key]: e.target.value })}
                />
              </label>
            ))}
            <Button>保存时间</Button>
          </form>
        </section>
        <section className="panel">
          <h3>搜索热度</h3>
          <p className="hint">
            使用有权使用的数据。导入 UTF-8 CSV，热度为 0 至 100
            的整数。分类与来源可留空。同商店同词会覆盖旧值。
          </p>
          <pre className="overflow-auto bg-muted p-3 rounded-lg text-xs leading-6">
            {'keyword,store,popularity,category,source\nhabit,us,65,Productivity,CSV'}
          </pre>
          <Upload />
          <p className="hint">未导入的热度留空。难度根据榜单前十名的标题、评分数与星级估算。</p>
        </section>
        <section className="panel">
          <h3>数据备份与恢复</h3>
          <Button variant="outline" asChild>
            <a href="/api/backup">
              <Download />
              下载完整备份
            </a>
          </Button>
          <p className="hint">仅可将声呐 JSON 备份恢复到空数据库。已有数据不会被覆盖。</p>
          <Upload restore />
        </section>
        <section className="panel">
          <h3>扩展服务</h3>
          <p className="hint">
            DeepL 翻译 · {settings.deepl ? '已配置' : '需配置 DEEPL_API_KEY'}
            <br />
            Ollama 本地提词 · {settings.ai ? '已配置' : '需配置 TIDESONAR_OLLAMA_MODEL'}
          </p>
        </section>
      </div>
    </Page>
  )
}
