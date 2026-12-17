import { Filters } from './components/Filters'
import { Insight } from './components/Insight'
import { ImportButton, ThemeSwitch } from './components/Toolbar'
import { localReport } from './snapshot'
import { useMemo, useState } from 'react'
import { Activity, CalendarDays, ChevronDown, TriangleAlert } from 'lucide-react'
import { useResource } from './api'
import { Metrics, Trend, Breakdown, date } from './components/Report'

const explanations = {
  missing_day: 'No observation was recorded. This day is excluded from totals.',
  duplicate: 'An identical record was counted once.',
  conflict: 'Conflicting records. The lowercase entry is included provisionally.',
  missing_latency: 'P95 latency unavailable. Other metrics are included.',
  negative_cost: 'A possible credit was excluded from spend pending review.'
}

function Coverage({ issues, coverage }) {
  if (!issues.length) return null
  return <details className="notice">
    <summary><TriangleAlert size={17}/><strong>{issues.length} data quality {issues.length === 1 ? 'issue' : 'issues'}</strong>
      <span>{coverage.observed} of {coverage.expected} service-days reported</span>
      <b>Details <ChevronDown size={15}/></b>
    </summary>
    <ul>{issues.map((issue, index) => <li key={[issue.service, issue.date, issue.type, index].join(':')}>
      <strong>{date(issue.date)} · {issue.service}</strong> — {issue.type === 'conflict' && !issue.selected ? 'Conflicting records were withheld pending review.' : explanations[issue.type]}
    </li>)}</ul>
  </details>
}

function Status({ resource }) {
  return <section className="panel status" role="status">{resource.failed
    ? <>Couldn’t load usage data. <button onClick={resource.retry}>Retry</button></>
    : 'Loading usage data…'}</section>
}

function Dashboard({ catalog, snapshot }) {
  const [service, select] = useState('')
  const [range, setRange] = useState({ from: catalog.from, to: catalog.to })
  const query = new URLSearchParams(range)
  if (service) query.set('service', service)
  const report = useResource(snapshot ? null : '/api/dashboard?' + query)
  const data = useMemo(() => snapshot ? localReport(snapshot, range, service) : report.data,
    [snapshot, range, service, report.data])
  return <>
    <div className="heading">
      <div><h1>Service Usage Overview</h1><p><CalendarDays size={15}/>{date(range.from)} – {date(range.to, true)}</p></div>
      <Filters {...{ catalog, service, select, range, setRange }}/>
    </div>
    {!data ? <Status resource={report}/> : <>
      {!data.message && <Metrics data={data}/>}
      {!data.message && <Insight insight={data.insight} service={service} select={select}/>}
      <Coverage {...data}/>
      {data.message ? <section className="panel status" role="status">{data.message}</section> : <>
        <Trend daily={data.daily}/>
        <Breakdown services={data.services} select={select}/>
      </>}
    </>}
  </>
}

export default function App() {
  const catalog = useResource('/api/services')
  const [snapshot, setSnapshot] = useState(null)
  const active = snapshot?.catalog ?? catalog.data
  return <>
    <header><div className="wrap bar">
      <div className="brand"><i><Activity size={23} strokeWidth={2.6}/></i>TracePilot</div>
      <span className="product">Operations Overview Dashboard</span>
      <div className="tools">
        {active && <span className="through">Data through <strong>{date(active.to, true)}</strong></span>}
        <ThemeSwitch/>
        <ImportButton onImport={data => setSnapshot({ ...data, id: (snapshot?.id ?? 0) + 1 })}/>
      </div>
    </div></header>
    <main className="wrap">
      {snapshot && <section className="source-bar">
        <span>Local file · <strong>{snapshot.name}</strong></span>
        <button onClick={() => setSnapshot(null)}>Restore default</button>
      </section>}
      {active ? <Dashboard key={snapshot?.id || 'default'} catalog={active} snapshot={snapshot}/> : <Status resource={catalog}/>}
    </main>
  </>
}
