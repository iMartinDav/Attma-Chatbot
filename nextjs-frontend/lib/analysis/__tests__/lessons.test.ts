import {
  extractLessons,
  failureSignature,
  lessonsInstructions,
  redactGeneric,
} from '../lessons';

const call = (id: string, toolName: string, input: unknown) => ({
  type: 'tool-call',
  toolCallId: id,
  toolName,
  input,
});

describe('extractLessons', () => {
  it('pairs a failure with the later call of the same tool that worked', () => {
    const lessons = extractLessons([
      {
        content: [
          call('a', 'prioritizeVariants', { variants: ['chr2:166848646 G>A'] }),
          {
            type: 'tool-error',
            toolCallId: 'a',
            toolName: 'prioritizeVariants',
            error: new Error('VEP could not parse "chr2:166848646 G>A"'),
          },
        ],
      },
      {
        content: [
          call('b', 'prioritizeVariants', { variants: ['2-166848646-G-A'] }),
          {
            type: 'tool-result',
            toolCallId: 'b',
            toolName: 'prioritizeVariants',
            output: { variants: [] },
          },
        ],
      },
    ]);
    expect(lessons).toHaveLength(1);
    expect(lessons[0].fixedInput).toContain('2-166848646-G-A');
    expect(lessons[0].error).toContain('VEP could not parse');
  });

  it('keeps an unfixed soft failure as a pitfall and ignores report refusals', () => {
    const lessons = extractLessons([
      {
        content: [
          call('a', 'setChecklist', { items: [] }),
          {
            type: 'tool-result',
            toolCallId: 'a',
            toolName: 'setChecklist',
            output: {
              ok: false,
              problems: ['Checklist must have 4 to 8 items, not 0.'],
            },
          },
        ],
      },
      {
        content: [
          call('b', 'submitReport', {}),
          {
            type: 'tool-result',
            toolCallId: 'b',
            toolName: 'submitReport',
            output: { ok: false, problems: ['x'] },
          },
        ],
      },
    ]);
    expect(lessons.map((l) => [l.toolName, l.fixedInput])).toEqual([
      ['setChecklist', null],
    ]);
  });

  it('never stores identifiers, and groups failures that differ only in numbers', () => {
    const [lesson] = extractLessons([
      {
        content: [
          call('a', 'runPython', {
            code: "load('Patient: Maria Lopez MRN 00849204')",
          }),
          {
            type: 'tool-error',
            toolCallId: 'a',
            toolName: 'runPython',
            error: 'File not found',
          },
        ],
      },
    ]);
    expect(lesson.failedInput).not.toMatch(/Maria|00849204/);
    expect(lesson.failedInput).toContain('[PERSON]');
    expect(failureSignature('vep', 'timeout after 30 s')).toBe(
      failureSignature('vep', 'timeout after 45 s'),
    );
    expect(redactGeneric('DOB 03/14/1987')).toBe('DOB [DOB]');
  });

  it('turns stored lessons into instructions, fixed ones with their working input', () => {
    const text = lessonsInstructions([
      {
        toolName: 'prioritizeVariants',
        error: 'bad format',
        fixedInput: '2-1-G-A',
        hits: 3,
      },
    ]);
    expect(text).toContain('prioritizeVariants failed 3x');
    expect(text).toContain('2-1-G-A');
    expect(lessonsInstructions([])).toBe('');
  });
});
