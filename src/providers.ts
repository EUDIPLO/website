import { SHOW_DRAFTS } from "./drafts";
import { getCollection, type CollectionEntry } from "astro:content";

export type Provider = CollectionEntry<"providers">;
export type Report = CollectionEntry<"provider-reports">;

// Reports cover fixed half-years: H1 is January to June, H2 July to December.
// A report is due three months after its half-year: H1 by 30 September, H2 by
// 31 March of the next year.
export interface Period {
  year: number;
  half: 1 | 2;
}

export const periodOf = (date: Date): Period => ({
  year: date.getUTCFullYear(),
  half: date.getUTCMonth() < 6 ? 1 : 2,
});
export const parsePeriod = (key: string): Period => ({
  year: Number(key.slice(0, 4)),
  half: key.endsWith("H1") ? 1 : 2,
});
export const periodKey = ({ year, half }: Period) => `${year}-H${half}`;
const index = ({ year, half }: Period) => year * 2 + half - 1;
const fromIndex = (i: number): Period => ({ year: Math.floor(i / 2), half: ((i % 2) + 1) as 1 | 2 });
export const comparePeriods = (a: Period, b: Period) => index(a) - index(b);

export const periodName = ({ year, half }: Period) => `${year} H${half}`;
export const periodRange = ({ year, half }: Period) =>
  half === 1 ? `January to June ${year}` : `July to December ${year}`;
// Last day of the third month after the half-year, end of day UTC.
export const dueDate = ({ year, half }: Period) =>
  half === 1 ? new Date(Date.UTC(year, 9, 0, 23, 59, 59)) : new Date(Date.UTC(year + 1, 3, 0, 23, 59, 59));

// The pages are static; "now" is the build time. The site is rebuilt at least monthly.
export const NOW = new Date();

export type Status =
  | { kind: "former"; until: Date }
  | { kind: "new"; period: Period; due: Date }
  | { kind: "current"; period: Period }
  | { kind: "due"; period: Period; due: Date }
  | { kind: "overdue"; period: Period; due: Date };

// The half-years a provider owes a report for: from the one it was listed in
// to the last one that has ended (or the one it stopped in).
export function requiredPeriods(provider: Provider, now = NOW): Period[] {
  const first = index(periodOf(provider.data.since));
  const end = provider.data.until ?? now;
  let last = index(periodOf(end)) - 1;
  if (provider.data.until) last += 1;
  const periods: Period[] = [];
  for (let i = first; i <= last; i++) periods.push(fromIndex(i));
  return periods;
}

export function status(provider: Provider, reports: Report[], now = NOW): Status {
  if (provider.data.until) return { kind: "former", until: provider.data.until };
  const required = requiredPeriods(provider, now);
  if (required.length === 0) {
    const period = periodOf(provider.data.since);
    return { kind: "new", period, due: dueDate(period) };
  }
  const has = new Set(reports.map((report) => report.data.period));
  // Not empty: checked above.
  const latest = required.at(-1)!;
  if (has.has(periodKey(latest))) return { kind: "current", period: latest };
  // The latest half-year has ended, but its report may not be due yet.
  if (now <= dueDate(latest)) {
    const previous = required.at(-2);
    if (!previous || has.has(periodKey(previous))) return { kind: "due", period: latest, due: dueDate(latest) };
    return { kind: "overdue", period: previous, due: dueDate(previous) };
  }
  return { kind: "overdue", period: latest, due: dueDate(latest) };
}

// Listed providers, each with its reports, newest first. Alphabetical here;
// the overview shuffles them in the browser on every visit, so none is ranked.
export async function getProviders() {
  const providers = await getCollection("providers", ({ data }) => SHOW_DRAFTS || !data.draft);
  const reports = await getCollection("provider-reports");
  const known = new Set((await getCollection("providers")).map((p) => p.id));
  for (const report of reports) {
    const [folder] = report.id.split("/");
    if (!known.has(report.data.provider.id)) throw new Error(`Report ${report.id}: unknown provider "${report.data.provider.id}"`);
    if (folder !== report.data.provider.id) throw new Error(`Report ${report.id}: lies in the folder of another provider`);
  }
  return providers
    .sort((a, b) => a.data.name.localeCompare(b.data.name, "en"))
    .map((provider) => {
      const own = reports
        .filter((report) => report.data.provider.id === provider.id)
        .sort((a, b) => comparePeriods(parsePeriod(b.data.period), parsePeriod(a.data.period)));
      return { provider, reports: own, status: status(provider, own) };
    });
}

export const languageName = (code: string) =>
  new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
