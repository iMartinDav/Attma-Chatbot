import { detectPhi, type PhiType } from './detect';

export interface PublicPhenotype {
  id: string;
  label: string;
}

export const MAX_PRIVATE_NOTE_LENGTH = 16_000;
export const LANDING_CHAT_DRAFT_KEY = 'attma:landing-chat-draft';
const MAX_SUGGESTIONS = 30;
const HPO_ID = /^HP:\d{7}$/;
const PRIVATE_NOTE_IDENTIFIERS = new Set<PhiType>([
  'PERSON',
  'MRN',
  'DOB',
  'NATIONAL_ID',
  'INSURANCE_ID',
  'SAMPLE_ID',
]);

/** Catch common record markers in the regular composer before a chat request. */
export function requiresPrivateNote(text: string): boolean {
  return detectPhi(text).some(({ type }) => PRIVATE_NOTE_IDENTIFIERS.has(type));
}

function words(text: string): string[] {
  return (
    text.toLowerCase().match(/hp:\d+(?![\p{L}\p{N}_])|[\p{L}\p{N}]+/gu) ?? []
  );
}

/** Suggest exact public ontology labels and IDs. A match is not a clinical assertion. */
export function findPublicPhenotypes(
  note: string,
  vocabulary: readonly PublicPhenotype[],
): PublicPhenotype[] {
  if (!note.trim() || note.length > MAX_PRIVATE_NOTE_LENGTH) return [];

  const input = words(note);
  const firstWordPositions = new Map<string, number[]>();
  input.forEach((word, index) => {
    const positions = firstWordPositions.get(word);
    if (positions) positions.push(index);
    else firstWordPositions.set(word, [index]);
  });

  const matches: Array<{
    term: PublicPhenotype;
    position: number;
    explicit: boolean;
  }> = [];
  for (const term of vocabulary) {
    if (!HPO_ID.test(term.id)) continue;
    const explicit = firstWordPositions.get(term.id.toLowerCase())?.[0];
    if (explicit !== undefined) {
      matches.push({ term, position: explicit, explicit: true });
      continue;
    }
    const [first, ...rest] = words(term.label);
    if (!first || (rest.length === 0 && first.length < 4)) continue;
    const position = firstWordPositions
      .get(first)
      ?.find((start) =>
        rest.every((word, offset) => word === input[start + offset + 1]),
      );
    if (position !== undefined)
      matches.push({ term, position, explicit: false });
  }

  matches.sort(
    (a, b) =>
      Number(b.explicit) - Number(a.explicit) || a.position - b.position,
  );
  return matches.slice(0, MAX_SUGGESTIONS).map(({ term }) => term);
}

/** The only note-derived data accepted by this builder are public ontology IDs. */
export function buildPrivateNotePrompt(
  candidates: readonly PublicPhenotype[],
  selected: ReadonlySet<string>,
): string | null {
  const ids = [...new Set(candidates.map(({ id }) => id))].filter(
    (id) => HPO_ID.test(id) && selected.has(id),
  );
  if (ids.length === 0) return null;

  return `Explain these public Human Phenotype Ontology terms in plain language and cite the ontology: ${ids.join(', ')}. Treat them as independent research lookups and do not infer a diagnosis or patient history.`;
}
