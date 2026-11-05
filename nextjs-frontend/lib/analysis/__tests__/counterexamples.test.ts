import { reportCounterexamples } from '../counterexamples';
import type { Fact, Report } from '../types';

const fact = (
  id: string,
  itemId: string,
  value: Fact['value'],
  path = `variants[0].${id}`,
): Fact => ({
  id,
  itemId,
  ref: 'r1',
  path,
  value,
  recordedAt: '2026-11-05T00:00:00Z',
});

const facts = [
  fact('f1', 'i1', 'SCN1A', 'variants[0].gene'),
  fact('f2', 'i1', 28.6, 'variants[0].cadd'),
  fact('f3', 'i2', 0.00012, 'variants[0].gnomad_af'),
  fact('f4', 'i2', 0.93, 'variants[0].alphamissense'),
];

const report = (
  findings: Report['findings'],
  answer = 'SCN1A ranks first.',
  gaps: string[] = [],
): Report => ({
  answer,
  findings,
  gaps,
});

describe('reportCounterexamples', () => {
  it('returns nothing when every number is a cited fact', () => {
    const r = report([
      {
        itemId: 'i1',
        status: 'proven',
        text: 'SCN1A, CADD 28.6.',
        factIds: ['f1', 'f2'],
      },
    ]);
    expect(reportCounterexamples(r, facts)).toEqual([]);
  });

  it('points at an uncited fact that holds the exact value', () => {
    const r = report([
      {
        itemId: 'i1',
        status: 'proven',
        text: 'AlphaMissense 0.93.',
        factIds: ['f1'],
      },
    ]);
    const [example] = reportCounterexamples(r, facts);
    expect(example.location).toBe('finding:i1');
    expect(example.fix).toMatch(/fact f4.*add f4 to this finding's factIds/);
  });

  it('gives the recorded value when the written one is close but wrong', () => {
    const r = report([
      {
        itemId: 'i1',
        status: 'proven',
        text: 'CADD 28.4.',
        factIds: ['f1', 'f2'],
      },
    ]);
    const [example] = reportCounterexamples(r, facts);
    expect(example.written).toBe('28.4');
    expect(example.nearest[0]).toMatchObject({
      factId: 'f2',
      value: '28.6',
      cited: true,
    });
    expect(example.fix).toMatch(/Closest recorded value is 28\.6 in fact f2/);
  });

  it('says to remove or record a number with nothing close', () => {
    const r = report([], 'SCN1A explains 71.5% of cases.');
    const [example] = reportCounterexamples(r, facts);
    expect(example.location).toBe('answer');
    expect(example.fix).toMatch(/Remove the number, or record the fact/);
  });

  it('accepts a percent written from a fraction and skips years and small counts', () => {
    const r = report([
      {
        itemId: 'i2',
        status: 'proven',
        text: 'AlphaMissense 93% in 2026, 2 tools agree.',
        factIds: ['f4'],
      },
    ]);
    expect(reportCounterexamples(r, facts)).toEqual([]);
  });
});
