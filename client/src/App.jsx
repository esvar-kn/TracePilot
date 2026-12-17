import { useState } from 'react'
import { Activity, CalendarDays, ChevronDown, Layers, RotateCcw, TriangleAlert } from 'lucide-react'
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
    <ul>{issues.map(issue => <li key={[issue.service, issue.date, issue.type].join(':')}>
      <strong>{date(issue.date)} · {issue.service}</strong> — {explanations[issue.type]}
    </li>)}</ul>
  </details>
}

function Status({ resource }) {
  return <section className="panel status" role="status">{resource.failed
    ? <>Couldn’t load usage data. <button onClick={resource.retry}>Retry</button></>
    : 'Loading usage data…'}</section>
}

function Dashboard({ catalog }) {
  const [service, select] = useState('')
  const report = useResource('/api/dashboard' + (service ? '?service=' + encodeURIComponent(service) : ''))
  const { data } = report
  return <>
    <div className="heading">
      <div><h1>Usage overview</h1><p><CalendarDays size={15}/>{date(catalog.from)} – {date(catalog.to, true)}</p></div>
      <div className="controls">
        <label><Layers size={16}/><select aria-label="Service" value={service} onChange={e => select(e.target.value)}>
          <option value="">All services</option>
          {catalog.services.map(name => <option key={name}>{name}</option>)}
        </select><ChevronDown size={16}/></label>
        <button className="reset" disabled={!service} onClick={() => select('')}><RotateCcw size={15}/>Reset</button>
      </div>
    </div>
    {!data ? <Status resource={report}/> : <>
      {!data.message && <Metrics data={data}/>}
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
  return <>
    <header><div className="wrap bar">
      <div className="brand"><i><Activity size={23} strokeWidth={2.6}/></i>TracePilot</div>
      <span className="product">Service operations</span>
      {catalog.data && <span className="through">Data through <strong>{date(catalog.data.to, true)}</strong></span>}
    </div></header>
    <main className="wrap">{catalog.data ? <Dashboard catalog={catalog.data}/> : <Status resource={catalog}/>}</main>
  </>
}
