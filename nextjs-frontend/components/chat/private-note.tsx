'use client';

import { useEffect, useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  buildPrivateNotePrompt,
  findPublicPhenotypes,
  MAX_PRIVATE_NOTE_LENGTH,
  type PublicPhenotype,
} from '@/lib/privacy/private-note';

const EXAMPLE_NOTE =
  'Mira Alder, MRN 90718426, was reviewed for hypotonia (HP:0001252) and seizures (HP:0001250). Ataxia was ruled out.';

export function PrivateNote({
  initialNote = '',
  onSend,
  vocabularyUrl = '/api/public-phenotypes',
}: {
  initialNote?: string;
  onSend?: (prompt: string) => void;
  vocabularyUrl?: string;
}) {
  const noteId = useId();
  const [note, setNote] = useState(initialNote);
  const [vocabulary, setVocabulary] = useState<PublicPhenotype[]>();
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [candidates, setCandidates] = useState<PublicPhenotype[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const prompt = candidates
    ? buildPrivateNotePrompt(candidates, selected)
    : null;

  useEffect(() => {
    const controller = new AbortController();
    fetch(vocabularyUrl, {
      signal: controller.signal,
      credentials: 'omit',
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Public vocabulary unavailable');
        return (await response.json()) as PublicPhenotype[];
      })
      .then((terms) => {
        if (!controller.signal.aborted) setVocabulary(terms);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [attempt, vocabularyUrl]);

  function changeNote(value: string) {
    setNote(value);
    setCandidates(null);
    setSelected(new Set());
  }

  function toggleTerm(id: string) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-4 text-left">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={noteId} className="text-sm font-medium">
            Note on this device
          </label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => changeNote(EXAMPLE_NOTE)}
          >
            Load fictional example
          </Button>
        </div>
        <Textarea
          id={noteId}
          value={note}
          rows={4}
          onChange={(event) => changeNote(event.target.value)}
          maxLength={MAX_PRIVATE_NOTE_LENGTH}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Type or paste a note here."
        />
        <p className="text-xs text-muted-foreground">
          Attma keeps this note in this tab. Choose only public terms you are
          permitted to share.
        </p>
      </div>
      {loadError ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          Public vocabulary unavailable.
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setLoadError(false);
              setAttempt((value) => value + 1);
            }}
          >
            Retry
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="secondary"
          disabled={
            !vocabulary || !note.trim() || note.length > MAX_PRIVATE_NOTE_LENGTH
          }
          onClick={() => {
            if (vocabulary)
              setCandidates(findPublicPhenotypes(note, vocabulary));
          }}
        >
          {vocabulary
            ? 'Find public phenotype terms'
            : 'Loading public vocabulary…'}
        </Button>
      )}
      {note.length > MAX_PRIVATE_NOTE_LENGTH && (
        <p role="status" className="text-sm">
          Keep the note to {MAX_PRIVATE_NOTE_LENGTH.toLocaleString()} characters
          to find terms.
        </p>
      )}
      {candidates?.length === 0 && (
        <p role="status" className="text-sm">
          No exact public phenotype terms found. Try an HPO ID or the full
          ontology label.
        </p>
      )}
      {candidates && candidates.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">
            Choose terms to look up
          </legend>
          <p className="text-xs text-muted-foreground" id={`${noteId}-review`}>
            Suggestions include terms that may be negated or uncertain. Check
            each one before selecting it.
          </p>
          <div
            className="max-h-40 overflow-y-auto rounded-lg border border-border"
            aria-describedby={`${noteId}-review`}
          >
            {candidates.map(({ id, label }) => (
              <label
                key={id}
                className="flex cursor-pointer items-start gap-3 px-3 py-2 text-sm hover:bg-muted"
              >
                <input
                  type="checkbox"
                  checked={selected.has(id)}
                  onChange={() => toggleTerm(id)}
                  className="mt-1 accent-primary"
                />
                <span>
                  {label}{' '}
                  <span className="font-mono text-xs text-muted-foreground">
                    {id}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {candidates && (
        <section
          className="space-y-2 rounded-lg border border-border bg-muted/50 p-3"
          aria-label="Chat request preview"
        >
          <h2 className="text-sm font-medium">
            {onSend ? 'What Attma will send' : 'What Attma would send'}
          </h2>
          <p
            aria-live="polite"
            className="break-words font-mono text-xs leading-relaxed"
          >
            {prompt ?? 'No request. Select at least one public term.'}
          </p>
        </section>
      )}
      {onSend && prompt && (
        <Button type="button" onClick={() => onSend(prompt)}>
          Send selected terms
        </Button>
      )}
    </div>
  );
}
