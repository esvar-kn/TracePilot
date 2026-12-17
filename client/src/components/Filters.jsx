import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Check, ChevronDown, Layers, RotateCcw, Search } from 'lucide-react'
import { date } from './Report'

function Picker({ icon: Icon, label, value, children }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const trigger = useRef(null)
  function close() {
    setOpen(false)
    trigger.current.focus()
  }
  useEffect(() => {
    if (!open) return
    const outside = e => {
      if (!box.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  return <div className="picker" ref={box} onKeyDown={e => {
    if (open && e.key === 'Escape') close()
  }}>
    <button className="trigger" ref={trigger} aria-label={label + ': ' + value}
      aria-expanded={open} onClick={() => setOpen(!open)}>
      <Icon size={16}/>{value}<ChevronDown size={15}/>
    </button>
    {open && <div className="panel popover">{children(close)}</div>}
  </div>
}

function Services({ names, service, choose }) {
  const [query, setQuery] = useState('')
  const matches = names.filter(name => name.toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <div className="lookup"><Search size={16}/><input autoFocus type="search" aria-label="Search services"
      placeholder="Search services" value={query} onChange={e => setQuery(e.target.value)}
      onKeyDown={e => {
        if (e.key === 'Enter' && matches.length === 1) {
          e.preventDefault()
          choose(matches[0])
        }
      }}/></div>
    {(!query.trim() ? ['', ...matches] : matches).map(name =>
      <button key={name} className="option" aria-pressed={service === name} onClick={() => choose(name)}>
        {name || 'All services'}{service === name && <Check size={15}/>}
      </button>)}
    {!matches.length && <p>No matching services.</p>}
  </>
}

function Dates({ catalog, range, apply }) {
  const [draft, setDraft] = useState(range)
  const invalid = draft.from > draft.to
  function preset(days) {
    const start = new Date(catalog.to)
    start.setUTCDate(start.getUTCDate() - days + 1)
    const from = start.toISOString().slice(0, 10)
    apply({ from: from < catalog.from ? catalog.from : from, to: catalog.to })
  }
  return <form onSubmit={e => { e.preventDefault(); if (!invalid) apply(draft) }}>
    <div className="presets">{[7, 14, 30].map(days =>
      <button type="button" key={days} onClick={() => preset(days)}>Last {days} days</button>)}</div>
    {['from', 'to'].map(key => <label key={key}>{key === 'from' ? 'From' : 'To'}
      <input type="date" required min={catalog.from} max={catalog.to} value={draft[key]}
        onChange={e => setDraft({ ...draft, [key]: e.target.value })}/>
    </label>)}
    {invalid && <p role="alert">Start date must be on or before end date.</p>}
    <button className="apply" disabled={invalid}>Apply dates</button>
  </form>
}

export function Filters({ catalog, service, select, range, setRange }) {
  const full = { from: catalog.from, to: catalog.to }
  return <div className="controls">
    <Picker icon={Layers} label="Service" value={service || 'All services'}>
      {close => <Services names={catalog.services} service={service} choose={name => { select(name); close() }}/>}
    </Picker>
    <Picker icon={CalendarDays} label="Date range" value={date(range.from) + ' – ' + date(range.to)}>
      {close => <Dates catalog={catalog} range={range} apply={next => { setRange(next); close() }}/>}
    </Picker>
    <button className="reset" disabled={!service && range.from === full.from && range.to === full.to}
      onClick={() => { select(''); setRange(full) }}><RotateCcw size={15}/>Reset</button>
  </div>
}
