import { buildReceipts } from '../receipts';
import type { Fact } from '../types';

const facts: Fact[] = [
  {
    id: 'f1',
    itemId: 'i1',
    ref: 'r1',
    path: 'variants[0].gene',
    value: 'SCN1A',
    recordedAt: 't',
  },
  {
    id: 'f2',
    itemId: 'i1',
    ref: 'r1',
    path: 'variants[0].cadd',
    value: 28.6,
    recordedAt: 't',
  },
  {
    id: 'f3',
    itemId: 'i2',
    ref: 'r1',
    path: 'variants[0].cadd',
    value: 30,
    recordedAt: 't',
  },
];
const snapshot = {
  results: {
    r1: {
      toolName: 'prioritizeVariants',
      output: { variants: [{ gene: 'SCN1A', cadd: 28.6 }] },
    },
  },
};

describe('buildReceipts', () => {
  it('numbers cited facts in report order and re-verifies each against the saved output', () => {
    const receipts = buildReceipts(
      {
        answer: 'SCN1A',
        gaps: [],
        findings: [
          { itemId: 'i2', status: 'proven', text: 'x', factIds: ['f3'] },
          {
            itemId: 'i1',
            status: 'proven',
            text: 'y',
            factIds: ['f1', 'f2', 'f3'],
          },
        ],
      },
      facts,
      snapshot,
    );
    expect(receipts.map((r) => `${r.id}:${r.factId}:${r.verified}`)).toEqual([
      'R1:f3:false',
      'R2:f1:true',
      'R3:f2:true',
    ]);
    expect(receipts[1].tool).toBe('prioritizeVariants');
  });

  it('has no receipts before a report exists', () => {
    expect(buildReceipts(null, facts, snapshot)).toEqual([]);
  });
});
