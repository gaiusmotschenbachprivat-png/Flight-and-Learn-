// Balances over time.
//
// Rule (documented in the app): a balance anchor (Kontostand) or a valuation (Depotwert) states the
// value at the END of its day. The value at any later day is the latest anchor plus all flows after it.
// Before the first anchor the value is derived backwards from it. Without anchors it is the sum of flows.
//
// Depot accounts are valued per position; the account value is the sum of its positions.
// Liabilities are kept as negative numbers internally (anchor values are entered as positive debt).
import type { Account, ID, ISODate, Transaction, WealthDB } from '../db/schema'

interface Series {
  anchors: { date: ISODate; value: number }[]
  flowDates: ISODate[]
  /** prefix sums: cum[i] = sum of deltas[0..i-1] */
  cum: number[]
  /** share flows for positions */
  shareCum?: number[]
}

interface Flow {
  key: ID
  date: ISODate
  delta: number
  shares?: number
}

const DEPOT_KINDS = new Set(['etf', 'fund'])
export const isDepot = (a: Pick<Account, 'kind'>) => DEPOT_KINDS.has(a.kind)

/** upper bound: first index with arr[i] > d */
function upper(arr: string[], d: string): number {
  let lo = 0
  let hi = arr.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (arr[mid] <= d) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** Signed cash flows of one transaction (who gains, who loses). */
export function txFlows(t: Transaction, accounts: Map<ID, Account>, firstPositionOf: (accountId: ID) => ID | undefined): Flow[] {
  const out: Flow[] = []
  const add = (accountId: ID | undefined, delta: number, shares?: number, positionId?: ID) => {
    if (!accountId || !delta) {
      if (!shares) return
    }
    const acc = accounts.get(accountId!)
    if (!acc) return
    if (isDepot(acc)) {
      const pid = positionId ?? firstPositionOf(acc.id)
      if (!pid) return
      out.push({ key: pid, date: t.date, delta, shares })
    } else out.push({ key: acc.id, date: t.date, delta })
  }
  const fee = t.fee ?? 0
  switch (t.type) {
    case 'income':
    case 'interest':
    case 'dividend':
      add(t.accountId, t.amount, undefined, t.positionId)
      break
    case 'expense':
    case 'fee':
    case 'tax':
      add(t.accountId, -t.amount, undefined, t.positionId)
      break
    case 'transfer':
      add(t.accountId, -t.amount)
      add(t.toAccountId, t.amount)
      break
    case 'buy':
      add(t.accountId, t.amount, t.shares ?? 0, t.positionId)
      if (t.cashAccountId) add(t.cashAccountId, -(t.amount + fee))
      break
    case 'sell':
      add(t.accountId, -t.amount, -(t.shares ?? 0), t.positionId)
      if (t.cashAccountId) add(t.cashAccountId, t.amount - fee)
      break
  }
  return out
}

export class Ledger {
  readonly db: WealthDB
  readonly accounts: Map<ID, Account>
  private series = new Map<ID, Series>()
  private positionsByAccount = new Map<ID, ID[]>()
  /** earliest date with any data */
  readonly startDate: ISODate | null

  constructor(db: WealthDB) {
    this.db = db
    this.accounts = new Map(db.accounts.map((a) => [a.id, a]))
    for (const p of db.positions) {
      const list = this.positionsByAccount.get(p.accountId) ?? []
      list.push(p.id)
      this.positionsByAccount.set(p.accountId, list)
    }
    const first = (accountId: ID) => this.positionsByAccount.get(accountId)?.[0]

    const anchors = new Map<ID, { date: ISODate; value: number }[]>()
    const push = (k: ID, date: ISODate, value: number) => {
      const list = anchors.get(k) ?? []
      list.push({ date, value })
      anchors.set(k, list)
    }
    for (const a of db.anchors) {
      const acc = this.accounts.get(a.accountId)
      if (!acc || isDepot(acc)) continue
      push(a.accountId, a.date, acc.kind === 'liability' ? -Math.abs(a.value) : a.value)
    }
    for (const v of db.valuations) push(v.positionId, v.date, v.value)

    const flows = new Map<ID, Flow[]>()
    for (const t of db.transactions) {
      for (const f of txFlows(t, this.accounts, first)) {
        const list = flows.get(f.key) ?? []
        list.push(f)
        flows.set(f.key, list)
      }
    }
    const keys = new Set<ID>([...anchors.keys(), ...flows.keys(), ...db.accounts.map((a) => a.id), ...db.positions.map((p) => p.id)])
    let start: string | null = null
    for (const k of keys) {
      const an = (anchors.get(k) ?? []).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
      // keep only the last anchor per day
      const dedup: typeof an = []
      for (const a of an) {
        if (dedup.length && dedup[dedup.length - 1].date === a.date) dedup[dedup.length - 1] = a
        else dedup.push(a)
      }
      const fl = (flows.get(k) ?? []).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
      const cum = [0]
      const shareCum = [0]
      for (const f of fl) {
        cum.push(cum[cum.length - 1] + f.delta)
        shareCum.push(shareCum[shareCum.length - 1] + (f.shares ?? 0))
      }
      this.series.set(k, { anchors: dedup, flowDates: fl.map((f) => f.date), cum, shareCum })
      const s0 = [dedup[0]?.date, fl[0]?.date].filter(Boolean).sort()[0]
      if (s0 && (!start || s0 < start)) start = s0
    }
    this.startDate = start
  }

  private flowSum(s: Series, afterExclusive: ISODate | null, untilInclusive: ISODate): number {
    const hi = upper(s.flowDates, untilInclusive)
    const lo = afterExclusive === null ? 0 : upper(s.flowDates, afterExclusive)
    return hi > lo ? s.cum[hi] - s.cum[lo] : -(s.cum[lo] - s.cum[hi])
  }

  /** Value of a series (account or position) at the end of `d`. */
  private valueOf(key: ID, d: ISODate): number {
    const s = this.series.get(key)
    if (!s) return 0
    const dates = s.anchors.map((a) => a.date)
    const i = upper(dates, d) - 1
    if (i >= 0) {
      const a = s.anchors[i]
      return a.value + this.flowSum(s, a.date, d)
    }
    if (s.anchors.length) {
      // before the first anchor: walk backwards
      const a = s.anchors[0]
      return a.value - this.flowSum(s, d, a.date)
    }
    return this.flowSum(s, null, d)
  }

  positionValue(positionId: ID, d: ISODate): number {
    return this.valueOf(positionId, d)
  }

  /** Shares held at end of day (sum of recorded trades). */
  positionShares(positionId: ID, d: ISODate): number {
    const s = this.series.get(positionId)
    if (!s || !s.shareCum) return 0
    return s.shareCum[upper(s.flowDates, d)]
  }

  positionsOf(accountId: ID): ID[] {
    return this.positionsByAccount.get(accountId) ?? []
  }

  /** Account value at end of day. Liabilities are negative. */
  accountValue(accountId: ID, d: ISODate): number {
    const acc = this.accounts.get(accountId)
    if (!acc) return 0
    if (isDepot(acc)) return this.positionsOf(accountId).reduce((s, p) => s + this.positionValue(p, d), 0)
    return this.valueOf(accountId, d)
  }

  /** Latest anchor/valuation date of an account (when it was last confirmed). */
  lastConfirmed(accountId: ID): ISODate | null {
    const acc = this.accounts.get(accountId)
    if (!acc) return null
    const keys = isDepot(acc) ? this.positionsOf(accountId) : [accountId]
    let best: string | null = null
    for (const k of keys) {
      const s = this.series.get(k)
      const last = s?.anchors[s.anchors.length - 1]?.date
      if (last && (!best || last > best)) best = last
    }
    return best
  }

  /** Date of the latest anchor at or before `d` for a non-depot account (used for UI hints). */
  anchorBefore(accountId: ID, d: ISODate): ISODate | null {
    const s = this.series.get(accountId)
    if (!s) return null
    const i = upper(s.anchors.map((a) => a.date), d) - 1
    return i >= 0 ? s.anchors[i].date : null
  }
}

const cache = new WeakMap<WealthDB, Ledger>()
/** Ledger is rebuilt only when the (immutable) db object changes. */
export function ledgerOf(db: WealthDB): Ledger {
  let l = cache.get(db)
  if (!l) {
    l = new Ledger(db)
    cache.set(db, l)
  }
  return l
}
