/**
 * Variant input cleaning benchmark.
 *
 * Each case is a list of candidate variants as researchers paste them, with
 * known problems planted on clean GRCh38 coordinates. Ground truth is what
 * was planted (the clean variant, or a rejection, and the problem codes),
 * never the output of the system under test.
 *
 *   bun scripts/benchmarks/variant-cleaning.ts
 */
import {
  type CleaningCode,
  normalizeVariants,
} from '../../lib/analysis/normalize-variants';
import { Rng } from './rng';

export const GENERATOR_VERSION = 'variant-cleaning-v1';
export const SEEDS = Array.from({ length: 200 }, (_, i) => 1000 + i);

interface PlantedInput {
  raw: string;
  /** The clean variant this input should become, or null if it must be rejected. */
  expected: string | null;
  codes: CleaningCode[];
}

export interface CleaningCase {
  seed: number;
  inputs: PlantedInput[];
}

const CONTIGS = [
  ...Array.from({ length: 22 }, (_, i) => String(i + 1)),
  'X',
  'Y',
];
const BASES = ['A', 'C', 'G', 'T'] as const;

function cleanVariant(
  rng: Rng,
  contig = rng.pick(CONTIGS),
): [string, number, string, string] {
  const ref = rng.pick(BASES);
  const alt = rng.pick(BASES.filter((b) => b !== ref));
  return [contig, rng.int(10_000, 200_000_000), ref, alt];
}

type Injector = (rng: Rng, used: string[]) => PlantedInput;

const key = ([c, p, r, a]: [string, number, string, string]) =>
  `${c}-${p}-${r}-${a}`;

const INJECTORS: Injector[] = [
  (rng) => {
    const v = cleanVariant(rng);
    return { raw: key(v), expected: key(v), codes: [] };
  },
  (rng) => {
    const v = cleanVariant(rng);
    return { raw: `chr${key(v)}`, expected: key(v), codes: ['CHR_PREFIX'] };
  },
  (rng) => {
    const [c, p, r, a] = cleanVariant(rng);
    const raw = rng.pick([
      `${c}:${p}:${r}:${a}`,
      `${c}_${p}_${r}_${a}`,
      `${c}:${p} ${r}>${a}`,
      `${c} ${p} ${r} ${a}`,
    ]);
    return { raw, expected: key([c, p, r, a]), codes: ['SEPARATOR'] };
  },
  (rng) => {
    const [c, p, r, a] = cleanVariant(rng);
    return {
      raw: `chr${c}:${p} ${r}>${a}`,
      expected: key([c, p, r, a]),
      codes: ['CHR_PREFIX', 'SEPARATOR'],
    };
  },
  (rng) => {
    const [c, p, r, a] = cleanVariant(rng);
    return {
      raw: `${c}-${p}-${r.toLowerCase()}-${a.toLowerCase()}`,
      expected: key([c, p, r, a]),
      codes: ['LOWERCASE_ALLELE'],
    };
  },
  (rng) => {
    const v = cleanVariant(rng);
    return { raw: `  ${key(v)} `, expected: key(v), codes: ['WHITESPACE'] };
  },
  (rng) => {
    const [, p, r, a] = cleanVariant(rng, 'MT');
    const pos = p % 16_569 || 1;
    return {
      raw: `chrM-${pos}-${r}-${a}`,
      expected: `MT-${pos}-${r}-${a}`,
      codes: ['CHR_PREFIX', 'MITO_ALIAS'],
    };
  },
  (rng, used) => {
    if (used.length === 0) {
      const v = cleanVariant(rng);
      return { raw: key(v), expected: key(v), codes: [] };
    }
    return { raw: rng.pick(used), expected: null, codes: ['DUPLICATE'] };
  },
  (rng) => {
    const v = cleanVariant(rng);
    return {
      raw: `${key(v)} (${rng.pick(['GRCh37', 'hg19'])})`,
      expected: null,
      codes: ['BUILD_GRCH37'],
    };
  },
  (rng) => {
    const [c, p, , a] = cleanVariant(rng);
    return {
      raw: `${c}-${p}-N-${a}`,
      expected: null,
      codes: ['INVALID_ALLELE'],
    };
  },
  (rng) => {
    const [c, p, r] = cleanVariant(rng);
    return { raw: `${c}-${p}-${r}`, expected: null, codes: ['MISSING_FIELD'] };
  },
  (rng) => {
    const [, p, r, a] = cleanVariant(rng);
    return {
      raw: `GL000220.1-${p}-${r}-${a}`,
      expected: null,
      codes: ['NONCANONICAL_CONTIG'],
    };
  },
];

export function generateCase(seed: number): CleaningCase {
  const rng = new Rng(seed);
  const inputs: PlantedInput[] = [];
  const used: string[] = [];
  const count = rng.int(6, 14);
  for (let i = 0; i < count; i += 1) {
    const planted = rng.pick(INJECTORS)(rng, used);
    // A planted clean variant could collide with an earlier one by chance; skip it.
    if (planted.expected && inputs.some((x) => x.expected === planted.expected))
      continue;
    inputs.push(planted);
    if (planted.codes.length === 0) used.push(planted.raw);
  }
  return { seed, inputs };
}

export interface CleaningOutput {
  normalized: string[];
  /** (input, code) pairs the system reported. */
  flags: Array<{ input: string; code: string }>;
}

export function scoreCase(c: CleaningCase, out: CleaningOutput) {
  const expected = new Set(
    c.inputs.map((x) => x.expected).filter((x): x is string => x !== null),
  );
  const got = new Set(out.normalized);
  const normalizedExact =
    expected.size === got.size && [...expected].every((v) => got.has(v));
  const truth = new Set(
    c.inputs.flatMap((x) => x.codes.map((code) => `${x.raw}\u0000${code}`)),
  );
  const said = new Set(out.flags.map((f) => `${f.input}\u0000${f.code}`));
  const tp = [...said].filter((f) => truth.has(f)).length;
  const precision =
    said.size === 0 ? (truth.size === 0 ? 1 : 0) : tp / said.size;
  const recall = truth.size === 0 ? 1 : tp / truth.size;
  const f1 =
    precision + recall === 0
      ? 0
      : (2 * precision * recall) / (precision + recall);
  return { normalizedExact, f1, pass: normalizedExact && f1 === 1 };
}

const SYSTEMS: Record<string, (c: CleaningCase) => CleaningOutput> = {
  attma: (c) => {
    const r = normalizeVariants(c.inputs.map((x) => x.raw));
    return {
      normalized: [...r.normalized, ...r.passthrough],
      flags: r.corrections.map((x) => ({ input: x.input, code: x.code })),
    };
  },
  // Baselines that must fail: change nothing, or flag everything.
  identity: (c) => ({
    normalized: c.inputs.map((x) => x.raw.trim()),
    flags: [],
  }),
  'flag-everything': (c) => ({
    normalized: c.inputs.map((x) => x.raw.trim()),
    flags: c.inputs.flatMap((x) =>
      [
        'CHR_PREFIX',
        'SEPARATOR',
        'LOWERCASE_ALLELE',
        'WHITESPACE',
        'MITO_ALIAS',
        'DUPLICATE',
        'BUILD_GRCH37',
        'INVALID_ALLELE',
        'MISSING_FIELD',
        'NONCANONICAL_CONTIG',
      ].map((code) => ({ input: x.raw, code })),
    ),
  }),
};

export function runVariantCleaning() {
  const cases = SEEDS.map(generateCase);
  const results: Record<
    string,
    { passRate: number; meanF1: number; misses: string[] }
  > = {};
  for (const [name, system] of Object.entries(SYSTEMS)) {
    let pass = 0;
    let f1 = 0;
    const misses: string[] = [];
    for (const c of cases) {
      const s = scoreCase(c, system(c));
      if (s.pass) pass += 1;
      else if (name === 'attma') misses.push(`seed ${c.seed}`);
      f1 += s.f1;
    }
    results[name] = {
      passRate: pass / cases.length,
      meanF1: f1 / cases.length,
      misses,
    };
  }
  return { generator: GENERATOR_VERSION, cases: cases.length, results };
}

if (import.meta.main) {
  const { cases, results } = runVariantCleaning();
  console.log(`Variant cleaning, ${cases} seeded cases (${GENERATOR_VERSION})`);
  for (const [name, r] of Object.entries(results)) {
    console.log(
      `  ${name.padEnd(16)} pass ${(100 * r.passRate).toFixed(1)}%  mean code F1 ${r.meanF1.toFixed(3)}`,
    );
  }
  const misses = results.attma.misses;
  console.log(
    misses.length
      ? `  attma misses: ${misses.slice(0, 10).join(', ')}`
      : '  attma misses: none',
  );
}
