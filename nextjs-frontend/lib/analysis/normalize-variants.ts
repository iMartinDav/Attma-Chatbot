/**
 * Deterministic clean-up of a candidate variant list before ranking.
 *
 * Researchers paste variants in many shapes ("chr7:117559590 G>A",
 * "7_117559590_g_a", "chrM-..."). Ensembl VEP and the ranking take GRCh38
 * "chr-pos-ref-alt", so every input is either rewritten to that form with a
 * named correction, or rejected with a named reason. Nothing is guessed: a
 * GRCh37 coordinate is rejected, not lifted over.
 */

export const CLEANING_CODES = [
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
] as const;

export type CleaningCode = (typeof CLEANING_CODES)[number];

export interface Correction {
  input: string;
  code: CleaningCode;
  /** The rewritten variant, or null when the input was rejected. */
  output: string | null;
}

export interface NormalizedVariants {
  normalized: string[];
  corrections: Correction[];
  /** Identifiers (rsIDs, HGVS) pass through untouched for VEP to resolve. */
  passthrough: string[];
}

const CONTIGS = new Set([
  ...Array.from({ length: 22 }, (_, i) => String(i + 1)),
  'X',
  'Y',
  'MT',
]);
const IDENTIFIER = /^(rs\d+|[A-Za-z]{1,4}_?\d+(\.\d+)?:[cgmnpr]\..+)$/i;
const GRCH37 = /\b(grch37|hg19|b37)\b/i;

export function normalizeVariants(inputs: string[]): NormalizedVariants {
  const normalized: string[] = [];
  const corrections: Correction[] = [];
  const passthrough: string[] = [];
  const seen = new Set<string>();

  for (const raw of inputs) {
    const reject = (code: CleaningCode) =>
      corrections.push({ input: raw, code, output: null });
    const fixes: CleaningCode[] = [];
    let text = raw;

    if (text !== text.trim() || /\s{2,}/.test(text)) {
      fixes.push('WHITESPACE');
      text = text.trim().replace(/\s+/g, ' ');
    }
    if (!text) continue;
    if (IDENTIFIER.test(text)) {
      passthrough.push(text);
      continue;
    }
    if (GRCH37.test(text)) {
      reject('BUILD_GRCH37');
      continue;
    }

    // Accept "-", ":", "_", "/" and "pos REF>ALT" as separators.
    const parts = text
      .replace(/\s*>\s*/g, '-')
      .split(/[\s:_/-]+/)
      .filter(Boolean);
    if (/[:_/>\s]/.test(text)) fixes.push('SEPARATOR');
    if (parts.length !== 4) {
      reject('MISSING_FIELD');
      continue;
    }
    let [contig, position, ref, alt] = parts;

    if (/^chr/i.test(contig)) {
      fixes.push('CHR_PREFIX');
      contig = contig.slice(3);
    }
    contig = contig.toUpperCase();
    if (contig === 'M') {
      fixes.push('MITO_ALIAS');
      contig = 'MT';
    }
    if (!CONTIGS.has(contig)) {
      reject('NONCANONICAL_CONTIG');
      continue;
    }
    if (!/^\d+$/.test(position) || Number(position) < 1) {
      reject('MISSING_FIELD');
      continue;
    }
    if (ref !== ref.toUpperCase() || alt !== alt.toUpperCase()) {
      fixes.push('LOWERCASE_ALLELE');
      ref = ref.toUpperCase();
      alt = alt.toUpperCase();
    }
    if (!/^[ACGT]+$/.test(ref) || !/^[ACGT]+$/.test(alt) || ref === alt) {
      reject('INVALID_ALLELE');
      continue;
    }

    const variant = `${contig}-${position}-${ref}-${alt}`;
    if (seen.has(variant)) {
      corrections.push({ input: raw, code: 'DUPLICATE', output: null });
      continue;
    }
    seen.add(variant);
    normalized.push(variant);
    for (const code of new Set(fixes))
      corrections.push({ input: raw, code, output: variant });
  }
  return { normalized, corrections, passthrough };
}
