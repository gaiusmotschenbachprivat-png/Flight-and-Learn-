// Month summary split into fixed costs, variable spending and saving/investing – each against its plan.
import { useState } from 'react'
import type { MonthBreakdown } from '../domain/budget'
import { Money, Progress, cx } from './kit'

function Part({ title, sub, spent, plan, invert, children }: { title: string; sub: string; spent: number; plan: number; invert?: boolean; children?: React.ReactNode }) {
  const over = !invert && plan > 0 && spent > plan + 0.004
  const rest = plan - spent
  return (
    <div className="py-3 first:pt-0">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-ink">{title}</div>
          <div className="truncate text-[11.5px] text-faint">{sub}</div>
        </div>
        <div className="shrink-0 text-right">
          <span className={cx('num text-[15px] font-semibold', invert ? 'text-pos' : over ? 'text-neg' : 'text-ink')}>
            <Money v={spent} />
          </span>
          <span className="num text-xs text-faint"> / <Money v={plan} /></span>
        </div>
      </div>
      {plan > 0 && <Progress value={Math.min(1, spent / plan)} tone={invert ? (spent >= plan ? 'pos' : 'gold') : over ? 'neg' : 'gold'} className="mt-2" />}
      {plan > 0 && (
        <div className={cx('mt-1 text-right text-[11.5px]', invert ? (rest <= 0 ? 'text-pos' : 'text-faint') : over ? 'text-neg' : 'text-faint')}>
          {invert ? rest <= 0 ? 'Sparziel erreicht' : <>noch <Money v={rest} /> offen</> : over ? <><Money v={-rest} /> über Plan</> : <>noch <Money v={rest} /> übrig</>}
        </div>
      )}
      {children}
    </div>
  )
}

export function MonthSplit({ b, investPlan }: { b: MonthBreakdown; investPlan: number }) {
  const [showFixed, setShowFixed] = useState(false)
  const total = b.fixed.spent + b.variable.spent
  const totalPlan = b.fixed.plan + b.variable.plan
  return (
    <div>
      <div className="divide-y divide-line">
        <Part title="Regelmäßige Ausgaben" sub="Miete, Abos & Co. – was du unter „Regelmäßig“ eingetragen hast" spent={b.fixed.spent} plan={b.fixed.plan}>
          {b.fixed.lines.length > 0 && (
            <>
              <button className="mt-1 text-[12px] text-muted underline-offset-2 hover:text-ink hover:underline" onClick={() => setShowFixed((v) => !v)} aria-expanded={showFixed}>
                {showFixed ? 'Einzelposten ausblenden ▴' : `Woraus sich ${b.fixed.plan.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })} zusammensetzen ▾`}
              </button>
              {showFixed && (
                <div className="mt-2 space-y-0.5 rounded-xl bg-surface-2/60 p-2.5 text-[13px]">
                  {b.fixed.lines.map((l, i) => (
                    <div key={i} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate text-ink-2">
                        <span className={cx('mr-1.5', l.booked ? 'text-pos' : 'text-faint')}>{l.booked ? '✓' : '○'}</span>
                        {l.name}
                      </span>
                      <Money v={l.amount} className="shrink-0" />
                    </div>
                  ))}
                  <div className="pt-1 text-[11px] text-faint">✓ diesen Monat gebucht · ○ noch offen</div>
                </div>
              )}
            </>
          )}
        </Part>
        <Part title="Variable Ausgaben" sub="Essen, Auto, Freizeit … – deine Budgets" spent={b.variable.spent} plan={b.variable.plan} />
        <Part title="Sparen & Investieren" sub="zählt nicht als Ausgabe – Ziel laut Sparplan" spent={b.saved} plan={investPlan} invert />
      </div>
      <div className="mt-1 flex items-baseline justify-between border-t border-line-strong pt-3 text-sm">
        <span className="font-medium text-ink">Ausgaben gesamt</span>
        <span className="num">
          <Money v={total} className="font-semibold" />
          <span className="text-xs text-faint"> / <Money v={totalPlan} /> geplant</span>
        </span>
      </div>
    </div>
  )
}
