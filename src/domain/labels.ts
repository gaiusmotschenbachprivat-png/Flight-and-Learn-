import type { Payer, TxType } from '../db/schema'

export const TX_LABEL: Record<TxType, string> = {
  income: 'Einnahme',
  expense: 'Ausgabe',
  transfer: 'Umbuchung',
  buy: 'Kauf',
  sell: 'Verkauf',
  interest: 'Zinsen',
  dividend: 'Ausschüttung',
  fee: 'Gebühr',
  tax: 'Steuer',
}

export const PAYER_LABEL: Record<Payer, string> = { self: 'Ich selbst', parents: 'Eltern', other: 'Andere' }

/** Signed effect of a transaction from the perspective of `accountId` (for lists). */
export function signedFor(t: { type: TxType; amount: number; accountId: string; toAccountId?: string; cashAccountId?: string; fee?: number }, accountId?: string): number {
  switch (t.type) {
    case 'income':
    case 'interest':
    case 'dividend':
      return t.amount
    case 'expense':
    case 'fee':
    case 'tax':
      return -t.amount
    case 'transfer':
      if (!accountId) return 0
      return t.toAccountId === accountId ? t.amount : -t.amount
    case 'buy':
      if (accountId && accountId === t.cashAccountId) return -(t.amount + (t.fee ?? 0))
      return t.amount
    case 'sell':
      if (accountId && accountId === t.cashAccountId) return t.amount - (t.fee ?? 0)
      return -t.amount
  }
}
