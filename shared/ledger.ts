import type { Entry, EntryAmounts, PaidType } from "./types.ts";

export const WAGE_MIN = 150;
export const WAGE_MAX = 2_000;
export const PAYMENT_MAX = 1_000_000;
export const PAID_TYPES: readonly PaidType[] = ["cash", "UPI", "kharchi", "advance"];

export function validAmounts(amounts: EntryAmounts, payment: boolean): boolean {
  const { wage, paid, paidType } = amounts;
  return Number.isInteger(wage) && Number.isInteger(paid) && PAID_TYPES.includes(paidType)
    && (payment ? wage === 0 && paid > 0 : wage >= WAGE_MIN && wage <= WAGE_MAX && paid >= 0)
    && paid <= PAYMENT_MAX;
}

export function indiaDate(offset = 0, now = Date.now()): string {
  return new Date(now + 5.5 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);
}

export function weekPeriod(previous = false, now = Date.now()) {
  const mondayOffset = (new Date(`${indiaDate(0, now)}T00:00:00Z`).getUTCDay() + 6) % 7;
  return {
    start: indiaDate(-mondayOffset - (previous ? 7 : 0), now),
    end: indiaDate(previous ? -mondayOffset - 1 : 0, now),
  };
}

export function weeklyTotals(entries: Entry[], period: ReturnType<typeof weekPeriod>, thekedarId?: string) {
  const days = new Set<string>();
  let earned = 0;
  let paid = 0;
  for (const entry of entries) {
    if (entry.status !== "pakka" || entry.date < period.start || entry.date > period.end || (thekedarId && entry.thekedarId !== thekedarId)) continue;
    if (entry.kind !== "payment") {
      days.add(entry.date);
      earned += entry.wage;
    }
    paid += entry.paid;
  }
  return { days: days.size, earned, paid };
}

export function indianPhone(value: string | null): string | null {
  const digits = (value ?? "").replace(/[\s()+-]/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return /^\d{10}$/.test(digits) ? `+91${digits}` : null;
}
