/**
 * Phenotype case simulator: synthetic patients from the local HPO index.
 *
 * A case takes a disease with at least 6 annotated terms and a known gene,
 * samples 4 of its terms, and adds 0, 1 or 2 random noise terms. The score is
 * where the true disease ranks. Terms come from the disease's own annotation,
 * so this measures robustness to noise, not accuracy on real patients (the
 * held-out phenopacket benchmark does that). Offline and deterministic.
 *
 *   bun scripts/benchmarks/phenotype-sim.ts
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { getHpoEngine } from '../../lib/rare-disease/hpo-engine';
import { Rng } from './rng';

export const GENERATOR_VERSION = 'phenotype-sim-v1';
const CASES_PER_LEVEL = 150;
const NOISE_LEVELS = [0, 1, 2] as const;
const SAMPLED_TERMS = 4;

interface IndexFile {
  terms: string[];
  diseases: Array<{
    id: string;
    name: string;
    terms: number[];
    genes: string[];
  }>;
}

function loadIndex(): IndexFile {
  const file =
    process.env.HPO_INDEX_PATH ??
    path.join(process.cwd(), 'lib/rare-disease/data/hpo-index.json');
  return JSON.parse(readFileSync(file, 'utf8')) as IndexFile;
}

export function runPhenotypeSim() {
  const index = loadIndex();
  const engine = getHpoEngine();
  const eligible = index.diseases.filter(
    (d) => d.terms.length >= 6 && d.genes.length > 0,
  );
  const byLevel: Record<
    string,
    { top1: number; top10: number; n: number; misses: string[] }
  > = {};

  for (const noise of NOISE_LEVELS) {
    const rng = new Rng(7000 + noise);
    let top1 = 0;
    let top10 = 0;
    const misses: string[] = [];
    for (let i = 0; i < CASES_PER_LEVEL; i += 1) {
      const disease = rng.pick(eligible);
      const own = rng
        .sample(disease.terms, SAMPLED_TERMS)
        .map((t) => index.terms[t]);
      const noiseTerms = Array.from({ length: noise }, () =>
        rng.pick(index.terms),
      );
      const ranked = engine.rankDiseases([...own, ...noiseTerms], 10);
      // OMIM and Orphanet can list the same disease; a name match counts as the same disease.
      const at = ranked.findIndex(
        (d) =>
          d.id === disease.id ||
          d.name.toLowerCase() === disease.name.toLowerCase(),
      );
      if (at === 0) top1 += 1;
      if (at >= 0) top10 += 1;
      else misses.push(disease.id);
    }
    byLevel[`noise${noise}`] = {
      top1: top1 / CASES_PER_LEVEL,
      top10: top10 / CASES_PER_LEVEL,
      n: CASES_PER_LEVEL,
      misses,
    };
  }
  return {
    generator: GENERATOR_VERSION,
    eligibleDiseases: eligible.length,
    byLevel,
  };
}

if (import.meta.main) {
  const { eligibleDiseases, byLevel } = runPhenotypeSim();
  console.log(
    `Phenotype case simulator (${GENERATOR_VERSION}), ${eligibleDiseases} eligible diseases`,
  );
  for (const [level, r] of Object.entries(byLevel)) {
    console.log(
      `  ${level}: top-1 ${(100 * r.top1).toFixed(1)}%  top-10 ${(100 * r.top10).toFixed(1)}%  (n=${r.n})  misses e.g. ${r.misses.slice(0, 4).join(', ') || 'none'}`,
    );
  }
}
