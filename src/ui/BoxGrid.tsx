import type { ReactNode } from 'react'
import { boxNumber, dayName, seasonDates, shortDate } from '../lib/dates'

/** The booklet: pages of 20, 20 and 16 boxes, two columns, numbered down each column. */
export function BoxGrid({ start, end, today, stamped, skipped, picked, info, onTap, tapStamped = false }: {
  start: string; end: string; today: string; stamped: string[]
  /** Days that are not counted. */ skipped?: string[]
  picked?: Set<string>; onTap?: (date: string) => void; tapStamped?: boolean
  /** Extra lines per day. When given, only days that have some can be tapped. */
  info?: Map<string, ReactNode>
}) {
  const all = seasonDates(start, end)
  const pages = []
  for (let i = 0; i < all.length; i += 20) pages.push(all.slice(i, i + 20))
  const done = new Set(stamped)
  return (
    <div className="booklet">
      {pages.map((page) => (
        <div className="page" key={page[0]} style={{ gridTemplateRows: `repeat(${Math.ceil(page.length / 2)}, auto)` }}>
          {page.map((d) => {
            const isDone = done.has(d), isPicked = !!picked?.has(d), future = d > today, skip = !!skipped?.includes(d)
            const state = skip ? 'لا يُحسب' : isDone ? 'حاضر' : isPicked ? 'محدد' : future ? 'لم يأتِ بعد' : 'غائب'
            return (
              <button
                key={d} type="button"
                className={`box${isDone ? ' done' : ''}${isPicked ? ' picked' : ''}${future ? ' future' : ''}${d === today ? ' today' : ''}${skip ? ' skipped' : ''}${info ? ' detailed' : ''}`}
                disabled={!onTap || (skip && !info) || (info ? !info.has(d) : future || (isDone && !tapStamped))}
                aria-pressed={picked ? isPicked || isDone : undefined}
                aria-label={`${boxNumber(d, start)}، ${dayName(d)} ${shortDate(d)}، ${state}`}
                onClick={() => onTap?.(d)}
              >
                <b className="num">{boxNumber(d, start)}</b>
                <span className="day">{dayName(d)} <bdi>{shortDate(d)}</bdi></span>
                {skip && <span className="not-counted">لا يُحسب</span>}
                {info?.get(d)}
                {(isDone || isPicked) && <span className="stamp" aria-hidden>✓</span>}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
