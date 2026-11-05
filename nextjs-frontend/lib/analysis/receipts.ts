import { resolvePath } from './paths';
import type { AnalysisSnapshot, Fact, Report } from './types';
import { formatValue, valuesEqual } from './verify';

/**
 * Evidence receipts: every fact a report cites, numbered R1..Rn in the order
 * the report uses them, with the tool that produced it and where in that
 * tool's output it sits. `verified` is computed again from the saved tool
 * output wherever this runs (the reviewer's browser included), so the check
 * does not rest on the server's word.
 */
export interface Receipt {
  id: string;
  factId: string;
  tool: string;
  ref: string;
  path: string;
  value: string;
  verified: boolean;
}

export function buildReceipts(
  report: Report | null,
  facts: Fact[],
  snapshot: Pick<AnalysisSnapshot, 'results'>,
): Receipt[] {
  if (!report) return [];
  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const order: string[] = [];
  for (const finding of report.findings) {
    for (const factId of finding.factIds) {
      if (!order.includes(factId) && byId.has(factId)) order.push(factId);
    }
  }
  return order.map((factId, index) => {
    const fact = byId.get(factId) as Fact;
    const captured = snapshot.results[fact.ref];
    const resolved = captured ? resolvePath(captured.output, fact.path) : null;
    return {
      id: `R${index + 1}`,
      factId,
      tool: captured?.toolName ?? 'unknown tool',
      ref: fact.ref,
      path: fact.path,
      value: formatValue(fact.value),
      verified: Boolean(
        resolved?.found && valuesEqual(fact.value, resolved.value),
      ),
    };
  });
}
