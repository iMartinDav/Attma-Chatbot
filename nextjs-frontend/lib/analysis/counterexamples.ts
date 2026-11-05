import type { Fact, Report } from './types';
import { formatValue, parseNumeric } from './verify';

/**
 * Counterexamples for a refused report.
 *
 * A refusal that only says "number 28.4 has no cited fact" leaves the agent
 * to guess. As an exact solver does for a proposed rule, the gate instead
 * returns the evidence that contradicts the claim: where the number is, the
 * recorded facts closest to it, and the repair that would pass. A number
 * that equals a recorded fact the finding forgot to cite gets "cite f5"; a
 * number near a cited fact gets "write 28.6 as recorded in f3"; a number with
 * nothing close gets "remove it or record the fact first".
 */

export interface Counterexample {
  /** "finding:<itemId>", "answer" or "gap:<index>". */
  location: string;
  written: string;
  /** Recorded facts nearest to the written number, closest first (at most 3). */
  nearest: Array<{
    factId: string;
    value: string;
    path: string;
    cited: boolean;
  }>;
  fix: string;
}

const NUMBER = /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?%?/g;

function standalone(text: string, index: number, raw: string): boolean {
  const before = index > 0 ? text[index - 1] : '';
  const after = text[index + raw.length] ?? '';
  return !/[A-Za-z0-9_:.]/.test(before) && !/[A-Za-z_]/.test(after);
}

function numericValue(raw: string): { value: number; percent: boolean } | null {
  const percent = raw.endsWith('%');
  const value = Number(percent ? raw.slice(0, -1) : raw);
  return Number.isFinite(value) ? { value, percent } : null;
}

function closeness(written: number, percent: boolean, fact: number): number {
  const candidates = percent ? [fact, fact * 100] : [fact];
  return Math.min(
    ...candidates.map(
      (c) =>
        Math.abs(c - written) / Math.max(Math.abs(written), Math.abs(c), 1e-12),
    ),
  );
}

function exact(written: number, percent: boolean, fact: number): boolean {
  return closeness(written, percent, fact) < 1e-9;
}

function counterexampleFor(
  location: string,
  raw: string,
  cited: Set<string>,
  facts: Fact[],
): Counterexample | null {
  const parsed = numericValue(raw);
  if (!parsed) return null;
  const numeric = facts
    .map((fact) => ({ fact, n: parseNumeric(fact.value) }))
    .filter((entry): entry is { fact: Fact; n: number } => entry.n !== null)
    .map((entry) => ({
      ...entry,
      distance: closeness(parsed.value, parsed.percent, entry.n),
    }))
    .sort((a, b) => a.distance - b.distance);

  // A cited fact already holds this value: not a counterexample.
  if (
    numeric.some(
      (e) => cited.has(e.fact.id) && exact(parsed.value, parsed.percent, e.n),
    )
  ) {
    return null;
  }

  const nearest = numeric.slice(0, 3).map(({ fact }) => ({
    factId: fact.id,
    value: formatValue(fact.value),
    path: fact.path,
    cited: cited.has(fact.id),
  }));
  const uncitedExact = numeric.find(
    (e) => !cited.has(e.fact.id) && exact(parsed.value, parsed.percent, e.n),
  );
  const near = numeric[0];

  let fix: string;
  if (uncitedExact) {
    fix = `${raw} is recorded as fact ${uncitedExact.fact.id} (${uncitedExact.fact.path}); add ${uncitedExact.fact.id} to this finding's factIds.`;
  } else if (near && near.distance <= 0.05) {
    fix = `Closest recorded value is ${formatValue(near.fact.value)} in fact ${near.fact.id} (${near.fact.path}); write it exactly as recorded${cited.has(near.fact.id) ? '' : ` and cite ${near.fact.id}`}.`;
  } else {
    fix = `No recorded fact is close to ${raw}. Remove the number, or record the fact it comes from with recordFact and cite it.`;
  }
  return { location, written: raw, nearest, fix };
}

function scan(
  location: string,
  text: string,
  cited: Set<string>,
  facts: Fact[],
): Counterexample[] {
  const out: Counterexample[] = [];
  for (const match of text.matchAll(NUMBER)) {
    const raw = match[0];
    if (!standalone(text, match.index ?? 0, raw)) continue;
    const parsed = numericValue(raw);
    if (!parsed) continue;
    const integer =
      !raw.includes('.') && !/[eE]/.test(raw) && !raw.endsWith('%');
    // Same exemptions as the gate: small structural counts and years.
    if (
      integer &&
      (Math.abs(parsed.value) <= 3 ||
        (parsed.value >= 1900 && parsed.value <= 2099))
    ) {
      continue;
    }
    const example = counterexampleFor(location, raw, cited, facts);
    if (example) out.push(example);
  }
  return out;
}

/**
 * Counterexamples for every unsupported number in a report. Findings are
 * checked against their own cited facts; the answer and gaps against all
 * facts the report cites. Every recorded fact is a candidate repair.
 */
export function reportCounterexamples(
  report: Report,
  facts: Fact[],
): Counterexample[] {
  const examples: Counterexample[] = [];
  const allCited = new Set(report.findings.flatMap((f) => f.factIds));
  for (const finding of report.findings) {
    examples.push(
      ...scan(
        `finding:${finding.itemId}`,
        finding.text,
        new Set(finding.factIds),
        facts,
      ),
    );
  }
  examples.push(...scan('answer', report.answer, allCited, facts));
  report.gaps.forEach((gap, index) => {
    examples.push(...scan(`gap:${index}`, gap, allCited, facts));
  });
  return examples;
}
