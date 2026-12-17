import { useState } from 'react'
import { ArrowDown, ArrowUp, ArrowLeftRight, CircleAlert, Wallet, Search, Bell, Image, Globe, KeyRound, CreditCard, BookOpen, FileText, Box } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export const date = (value, year = false) => new Date(value).toLocaleDateString('en-US',
  { timeZone: 'UTC', month: 'short', day: 'numeric', year: year ? 'numeric' : undefined })
const count = n => n == null ? 'N/A' : n.toLocaleString('en-US')
const percent = n => n == null ? 'N/A' : n.toFixed(4) + '%'
const money = n => n == null ? 'N/A' : (n / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const metrics = {
  requests: { label: 'Requests', color: 'var(--requests)', Icon: ArrowLeftRight, format: count },
  errorRate: { label: 'Error rate', color: 'var(--errors)', Icon: CircleAlert, format: percent },
  costCents: { label: 'Spend', color: 'var(--spend)', Icon: Wallet, format: money }
}

function Series({ metric, daily, small = false }) {
  const { color, format, label } = metrics[metric]
  const id = (small ? 'spark' : 'trend') + metric
  const ticks = daily.filter((_, i) => i === 0 || i === daily.length - 1 || (i + 1) % 5 === 0).map(d => d.date)
  const axis = n => metric === 'errorRate' ? +n.toFixed(3) + '%' : metric === 'costCents'
    ? '$' + n / 100 : Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 }).format(n)
  return <ResponsiveContainer width="100%" height="100%" minWidth={0}>
    <AreaChart data={daily} margin={small ? { top: 3, right: 1, left: 1, bottom: 0 } : { top: 10, right: 24, left: 0, bottom: 0 }} accessibilityLayer={!small}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={color} stopOpacity={0.23}/>
        <stop offset="100%" stopColor={color} stopOpacity={0.015}/>
      </linearGradient></defs>
      {!small && <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4"/>}
      {!small && <XAxis dataKey="date" ticks={ticks} tickFormatter={d => date(d)} axisLine={false} tick={{ fill: 'var(--muted)' }} tickLine={false} tickMargin={10} minTickGap={18}/>}
      <YAxis hide={small} width={62} domain={small ? ['dataMin', 'dataMax'] : [0, 'auto']} tickFormatter={axis} axisLine={false} tick={{ fill: 'var(--muted)' }} tickLine={false} tickMargin={10}/>
      {!small && <Tooltip contentStyle={{ background: 'var(--surface)', borderColor: 'var(--line)', borderRadius: 8 }} filterNull={false} labelFormatter={d => d ? date(d, true) : ''}
        formatter={(value, name, item) => [format(value) + (item.payload.coverage.observed < item.payload.coverage.expected ? ' · incomplete' : ''), label]}/>}
      <Area dataKey={metric} stroke={color} fill={'url(#' + id + ')'} strokeWidth={small ? 1.7 : 2.5}
        type="monotone" isAnimationActive={false} dot={daily.length === 1 ? { r: 3 } : false} activeDot={!small}/>
    </AreaChart>
  </ResponsiveContainer>
}

export function Metrics({ data: { summary, daily, coverage } }) {
  const notes = {
    requests: count(coverage.observed) + ' service-days',
    errorRate: count(summary.errors) + ' errors',
    costCents: { partial: 'Partial total', unavailable: 'Unavailable', complete: 'Total in USD' }[summary.spendStatus]
  }
  return <section className="cards" aria-label="Summary">
    {Object.entries(metrics).map(([key, { Icon, color, format }]) =>
      <article className="panel" key={key} style={{ '--accent': color }}>
        <h2><i><Icon size={17}/></i>{{ requests: 'Total Requests', errorRate: 'Error Rate', costCents: 'Reported Spend' }[key]}</h2>
        <strong>{format(summary[key])}</strong>
        <small>{notes[key]}</small>
        <div className="spark" aria-hidden="true"><Series small metric={key} daily={daily}/></div>
      </article>)}
  </section>
}

export function Trend({ daily }) {
  const [metric, setMetric] = useState('errorRate')
  return <section className="panel trend">
    <div className="row"><h2>Daily Trends</h2>
      <div className="tabs">{['errorRate', 'requests', 'costCents'].map(key =>
        <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>{metrics[key].label}</button>)}</div>
    </div>
    <div className="chart" aria-label={'Daily ' + metrics[metric].label}><Series daily={daily} metric={metric}/></div>
  </section>
}

const icons = { search: Search, notifications: Bell, 'media-resize': Image, 'web-gateway': Globe,
  'auth-api': KeyRound, 'payments-api': CreditCard, ledger: BookOpen, reports: FileText }
const columns = { service: 'Service', requests: 'Requests', errors: 'Errors', errorRate: 'Error rate', latestP95: 'Latest P95', costCents: 'Spend' }

export function Breakdown({ services, select }) {
  const [sort, setSort] = useState({ key: 'errors', desc: true })
  const Arrow = sort.desc ? ArrowDown : ArrowUp
  const value = row => sort.key === 'latestP95' ? row.latestP95?.ms : row[sort.key]
  const sorted = [...services].sort((a,b) => {
    const x = value(a), y = value(b)
    if (x == null || y == null) return Number(x == null) - Number(y == null)
    return (sort.desc ? -1 : 1) * (typeof x === 'string' ? x.localeCompare(y) : x - y)
  })
  return <section className="panel breakdown">
    <h2>Service Breakdown <span>{services.length}</span></h2>
    <div className="scroll" tabIndex={0}>
      <table aria-label="Service breakdown">
        <thead><tr>{Object.entries(columns).map(([key, name]) =>
          <th key={key} aria-sort={sort.key === key ? sort.desc ? 'descending' : 'ascending' : undefined}>
            <button onClick={() => setSort({ key, desc: sort.key === key ? !sort.desc : key !== 'service' })}>
              {name}{sort.key === key && <Arrow size={14}/>}
            </button>
          </th>)}</tr></thead>
        <tbody>{sorted.map(row => {
          const Icon = Object.hasOwn(icons, row.service) ? icons[row.service] : Box
          return <tr key={row.service}>
            <td><button onClick={() => select(row.service)}><Icon size={16}/>{row.service}</button></td>
            <td>{count(row.requests)}</td><td>{count(row.errors)}</td><td>{percent(row.errorRate)}</td>
            <td>{row.latestP95 ? <>{count(row.latestP95.ms)} ms <small>{date(row.latestP95.date)}</small></> : 'N/A'}</td>
            <td>{money(row.costCents)}{row.spendStatus === 'partial' && <small> Partial</small>}</td>
          </tr>
        })}</tbody>
      </table>
    </div>
  </section>
}
