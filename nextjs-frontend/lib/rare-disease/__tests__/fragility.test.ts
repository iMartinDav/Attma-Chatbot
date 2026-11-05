import { rankingFragility, type VariantCandidate } from '../rank';

const candidate = (over: Partial<VariantCandidate>): VariantCandidate => ({
  rank: 1,
  input: '2-166848646-G-A',
  gene: 'SCN1A',
  consequence: 'missense_variant',
  hgvsc: null,
  hgvsp: 'p.Arg1648His',
  gnomadAf: null,
  clinvar: [],
  alphaMissense: { score: 0.95, class: 'likely_pathogenic' },
  cadd: 28.6,
  variantScore: 0.95,
  phenotypeScore: 1,
  combinedScore: 0.975,
  reasons: [],
  ...over,
});

describe('rankingFragility', () => {
  it('is robust when no single change closes a wide margin', () => {
    const f = rankingFragility(
      [
        candidate({}),
        candidate({
          gene: 'TTN',
          hgvsp: 'p.Ala1Val',
          alphaMissense: { score: 0.1, class: 'likely_benign' },
          phenotypeScore: 0,
          gnomadAf: 0.02,
        }),
      ],
      true,
    );
    expect(f?.verdict).toBe('robust');
    expect(f?.flips).toEqual([]);
    expect(f?.holds.length).toBeGreaterThan(2);
  });

  it('is fragile when losing the phenotype link would flip the ranking', () => {
    const f = rankingFragility(
      [
        candidate({
          alphaMissense: { score: 0.6, class: 'ambiguous' },
          phenotypeScore: 1,
        }),
        candidate({
          gene: 'KCNQ2',
          hgvsp: 'p.Arg201Cys',
          alphaMissense: { score: 0.98, class: 'likely_pathogenic' },
          phenotypeScore: 0.3,
        }),
      ],
      true,
    );
    expect(f?.verdict).toBe('fragile');
    expect(f?.flips.join(' ')).toMatch(/SCN1A lost its link to the phenotype/);
  });

  it('calls a near tie a tie and needs two candidates', () => {
    const a = candidate({});
    expect(
      rankingFragility([a, candidate({ gene: 'SCN2A' })], true)?.verdict,
    ).toBe('tied');
    expect(rankingFragility([a], true)).toBeNull();
  });
});
