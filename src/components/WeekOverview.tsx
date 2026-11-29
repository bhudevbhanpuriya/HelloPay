import { useState } from "react";
import { weekPeriod, weeklyTotals } from "../../shared/ledger.ts";
import type { Entry } from "../../shared/types.ts";
import { Icon } from "./Icon.tsx";

const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export default function WeekOverview({ entries }: { entries: Entry[] }) {
  const [previous, setPrevious] = useState(false);
  const period = weekPeriod(previous);
  const totals = weeklyTotals(entries, period);
  const range = [period.start, period.end].map((day) => date.format(new Date(day))).join(" – ");

  return (
    <section className="week-overview" aria-labelledby="weekly-heading">
      <header className="week-overview-head">
        <div>
          <h2 id="weekly-heading"><Icon name="calendar" size={18} /> Hafte ka hisaab</h2>
          <p>{range}</p>
        </div>
        <select aria-label="Kaunsa hafta" value={previous ? "previous" : "current"} onChange={(e) => setPrevious(e.target.value === "previous")}>
          <option value="current">Is hafte</option>
          <option value="previous">Pichhle hafte</option>
        </select>
      </header>
      <dl className="week-overview-totals" aria-live="polite">
        <div><dt>Din</dt><dd>{totals.days}</dd></div>
        <div><dt>Banta</dt><dd>{rupees.format(totals.earned)}</dd></div>
        <div><dt>Mila</dt><dd>{rupees.format(totals.paid)}</dd></div>
      </dl>
    </section>
  );
}
