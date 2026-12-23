import React, { useEffect, useState, createContext, useContext } from 'react'
import {
  Check,
  Sun,
  Flame,
  Leaf,
  Target,
  Cloud,
  Heart,
  Clock,
  Mountain,
  BookOpen,
  Timer,
  Activity,
  CalendarCheck,
  Droplet,
  NotebookPen,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Smile,
  Wind,
  Search,
  Loader2,
  TriangleAlert,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Progress } from '@/components/ui/progress'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
export const Context = createContext(null)
export const useDesk = () => useContext(Context)
export function useRequest(load, deps) {
  const [result, set] = useState({ loading: true })
  useEffect(() => {
    let active = true
    set({ loading: true })
    Promise.resolve()
      .then(load)
      .then((data) => active && set({ data }))
      .catch((e) => active && set({ error: e.message }))
    return () => {
      active = false
    }
  }, deps)
  return result
}
export function Status({ loading, error }) {
  return loading ? (
    <div className="row justify-center text-muted-foreground p-8">
      <Loader2 size={18} className="animate-spin" />
      正在读取…
    </div>
  ) : error ? (
    <div role="alert" className="row p-4 negative">
      <TriangleAlert size={16} />
      {error}
    </div>
  ) : null
}
export function Tip({ text, children }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent className="max-w-72 text-sm">{text}</TooltipContent>
    </Tooltip>
  )
}
export function Tool({ title, icon: Icon, className, ...props }) {
  return (
    <Tip text={title}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={title}
        className={cn('text-muted-foreground', className)}
        {...props}
      >
        <Icon />
      </Button>
    </Tip>
  )
}
export function Menu({ children, items }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        {items.filter(Boolean).map((row, i) =>
          row === '-' ? (
            <DropdownMenuSeparator key={i} />
          ) : (
            <DropdownMenuItem
              key={i}
              variant={row[2] ? 'destructive' : 'default'}
              onSelect={() => setTimeout(row[1], 0)}
            >
              {row[0]}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
export function Modal({ title, desc, children, wide = false }) {
  const { close } = useDesk()
  return (
    <Dialog open onOpenChange={(v) => !v && close()}>
      <DialogContent
        className={cn(
          'p-0 gap-0 flex flex-col overflow-hidden! w-[calc(100vw-2rem)]',
          wide ? 'sm:max-w-5xl' : 'sm:max-w-lg',
        )}
      >
        <DialogHeader className="px-6 py-5 border-b text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={desc ? 'text-xs' : 'sr-only'}>{desc || title}</DialogDescription>
        </DialogHeader>
        <div className="overflow-auto space-y-4 p-5">{children}</div>
      </DialogContent>
    </Dialog>
  )
}
export function SearchBox({ value, set, placeholder = '搜索关键词或备注', className, inputRef }) {
  return (
    <div className={cn('relative max-w-80 min-w-28', className)}>
      <Search className="absolute size-4 left-3 top-2.5 text-muted-foreground" />
      <Input
        ref={inputRef}
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        className="pl-9 text-[13px]!"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  )
}
export function Flag({ code }) {
  return code === 'us' ? (
    <svg className="w-5 rounded-[2px] ring-1 ring-black/10" viewBox="0 0 24 16">
      <rect width="24" height="16" fill="white" />
      <path
        stroke="#d63751"
        strokeWidth="1.35"
        d="M0 .6H24M0 3H24M0 5.5H24M0 8H24M0 10.5H24M0 13H24M0 15.4H24"
      />
      <rect width="10.5" height="9" fill="#374990" />
      <path stroke="white" strokeDasharray="1 1" d="M1 1.5h9M2 3.5h8M1 5.5h9M2 7.5h8" />
    </svg>
  ) : (
    <span className="mini font-medium text-[11px]">{code.toUpperCase()}</span>
  )
}
export function Country({ value, onChange, counts = {}, hints = false, all = false }) {
  const { stores } = useDesk()
  const [q, set] = useState(''),
    [open, pop] = useState(false),
    [byCount, sort] = useState(false)
  const selected = stores.find((s) => s.code === value)
  const list = stores
    .filter((s) => (!hints || s.front) && (s.code + s.name).toLowerCase().includes(q.toLowerCase()))
    .sort(
      (a, b) =>
        Number(byCount) * ((counts[b.code] || 0) - (counts[a.code] || 0)) ||
        Number(b.code === 'us') - Number(a.code === 'us') ||
        a.name.localeCompare(b.name, 'zh'),
    )
  function choose(code) {
    onChange(code)
    set('')
    pop(false)
  }
  return (
    <Popover open={open} onOpenChange={pop}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="max-w-44">
          <Flag code={value || 'all'} />
          <span className="truncate">{selected?.name || '全部商店'}</span>
          <ChevronsUpDown className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-2 space-y-2">
        <SearchBox value={q} set={set} placeholder="搜索商店名称或代码" />{' '}
        {selected && (
          <p className="hint px-2">{[selected.primary, ...selected.secondary].join(' · ')}</p>
        )}
        {!!Object.keys(counts).length && (
          <button className="action px-2 text-xs" onClick={() => sort(!byCount)}>
            {byCount ? '按名称排序' : '按词数排序'}
          </button>
        )}
        <div className="max-h-64 overflow-auto">
          {all && (
            <button className="side" onClick={() => choose('')}>
              全部商店
            </button>
          )}
          {list.map((s) => (
            <button
              className="side"
              key={s.code}
              data-active={s.code === value}
              onClick={() => choose(s.code)}
            >
              <Flag code={s.code} />
              {s.name}
              <span className="ml-auto">{counts[s.code] || ''}</span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
const art = [
  [Check, '#fa3974', '#ff745a'],
  [Flame, '#fe7325', '#f52d19'],
  [Check, '#2685ff', '#41bcf3'],
  [Sun, '#ffbe24', '#ff972b'],
  [Leaf, '#06965c', '#69cc74'],
  [Activity, '#191b2e', '#505469'],
  [Mountain, '#6962ff', '#368ff7'],
  [BookOpen, '#29aac2', '#43d9cd'],
  [Heart, '#f0366e', '#ff6779'],
  [CalendarCheck, '#3153ca', '#7483ff'],
  [Target, '#ff5317', '#ffb53b'],
  [Cloud, '#50b9ed', '#92dcff'],
  [Wind, '#8047c3', '#f569bd'],
  [Droplet, '#266aeb', '#43caff'],
  [NotebookPen, '#218274', '#40c585'],
  [Timer, '#222126', '#5a536b'],
  [ArrowUpRight, '#5a41d8', '#957dff'],
  [Smile, '#ff943b', '#ffd75a'],
]
export function Icon({ item, size = 25 }) {
  const [bad, fail] = useState(false)
  const [Glyph, a, b] =
    art[item.glyph ?? (item.demo ? 0 : Math.abs(item.app_id || item.id || 6) % art.length)]
  const url = item.icon
  return (
    <span
      className="inline-grid shrink-0 overflow-hidden place-items-center text-white ring-1 ring-black/5"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.245,
        background: 'linear-gradient(145deg,' + b + ',' + a + ')',
      }}
    >
      {!bad && url?.startsWith('https://') ? (
        <img
          className="size-full object-cover"
          referrerPolicy="no-referrer"
          alt=""
          loading="lazy"
          src={url}
          onError={() => fail(true)}
        />
      ) : item.glyph != null || item.demo ? (
        <span
          className={
            Glyph === Check ? 'grid place-items-center rounded-full border-2 border-white size-3/4' : ''
          }
        >
          <Glyph
            size={size * (Glyph === Check ? 0.5 : 0.68)}
            strokeWidth={Glyph === Check ? 3.4 : 2.3}
          />
        </span>
      ) : (
        <b style={{ fontSize: size * 0.52 }}>{item.name?.[0] || '?'}</b>
      )}
    </span>
  )
}
export function Meter({ n, hard = false }) {
  if (n == null) return <span className="text-muted-foreground">—</span>
  const color = (hard ? n >= 70 : n < 35)
    ? '[&>div]:bg-[#f46371]'
    : (hard ? n > 45 : n < 65)
      ? '[&>div]:bg-[#f5b636]'
      : '[&>div]:bg-[#26bc82]'
  return (
    <span className="row">
      <span className="w-6 font-medium">{n}</span>
      <Progress
        value={n}
        aria-label={hard ? '竞争难度' : '热度'}
        className={cn('h-[5px] bg-[#eaebf1] max-w-[72px] min-w-10', color)}
      />
    </span>
  )
}
export function Pager({ n, page, set, size = 50 }) {
  const total = Math.max(1, Math.ceil(n / size))
  return (
    <div className="spread text-xs text-muted-foreground">
      <span>共 {n.toLocaleString()} 项</span>
      <div className="row">
        <Tool title="上一页" icon={ChevronLeft} disabled={page <= 0} onClick={() => set(page - 1)} />
        {page + 1} / {total}
        <Tool
          title="下一页"
          icon={ChevronRight}
          disabled={page + 1 >= total}
          onClick={() => set(page + 1)}
        />
      </div>
    </div>
  )
}
export function Copy({ text, children = '复制' }) {
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        toast.success('已复制')
      }}
    >
      {children}
    </Button>
  )
}
export function Page({ title, sub, actions, children }) {
  return (
    <section className="overflow-auto flex-1">
      <div className="p-4 sm:p-6 lg:p-8 mx-auto max-w-[1550px] space-y-5">
        <div className="spread flex-wrap">
          <div>
            <h2 className="text-xl">{title}</h2>
            {sub && <p className="hint mt-1">{sub}</p>}
          </div>
          {actions}
        </div>
        {children}
      </div>
    </section>
  )
}
