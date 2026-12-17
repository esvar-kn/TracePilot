import { ArrowRight, TrendingUp, Info } from 'lucide-react'
import { date } from './Report'

const reasons = { incomplete: 'missing daily data', conflict: 'conflicting records', no_traffic: 'zero requests in one or both weeks' }
const messages = {
  short_range: 'Select at least 14 days to compare weekly error rates.',
  insufficient: 'No service has two complete, conflict-free weeks with traffic.',
  no_increase: 'No weekly error rate increased among eligible services.'
}
const period = week => date(week.from) + ' – ' + date(week.to)
const rate = week => week.errorRate.toFixed(4) + '%'

export function Insight({ insight, service, select }) {
  const { finding, windows, excluded, eligible, status } = insight
  return <section className="insight" aria-label="Weekly comparison">
    {finding ? <TrendingUp size={20}/> : <Info size={18}/>}
    <div>
      {finding ? <>
        <h2>{finding.service} error rate rose by {+finding.change.toPrecision(5)} percentage points</h2>
        <p>{period(windows.previous)}: {rate(finding.previous)} ({finding.previous.errors.toLocaleString('en-US')} errors)
          {' → '}{period(windows.current)}: {rate(finding.current)} ({finding.current.errors.toLocaleString('en-US')} errors)</p>
      </> : <strong>{messages[status]}</strong>}
      {windows && !finding && <p>{period(windows.previous)} vs. {period(windows.current)}</p>}
      {!!excluded?.length && <small>{eligible} of {eligible + excluded.length} eligible. Excluded {excluded.map(
        item => item.service + ' (' + reasons[item.reason] + ')').join(', ')}.</small>}
    </div>
    {finding && !service && <button onClick={() => select(finding.service)}>View {finding.service}<ArrowRight size={15}/></button>}
  </section>
}
