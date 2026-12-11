import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

import { MultimodalInput } from '../multimodal-input';

jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('../sources-selector', () => ({ SourcesSelector: () => null }));
jest.mock('../model-selector', () => ({ ModelSelector: () => null }));

function Composer({ sendMessage }: { sendMessage: jest.Mock }) {
  const [input, setInput] = useState('');

  return (
    <MultimodalInput
      chatId="6831d28b-4916-4a26-9933-817437b89fff"
      input={input}
      setInput={setInput}
      status="ready"
      stop={jest.fn()}
      messages={[]}
      setMessages={jest.fn()}
      sendMessage={sendMessage}
      isFullSize
    />
  );
}

it('hands only the reviewed preview to chat and never fetches with note data', async () => {
  const originalFetch = globalThis.fetch;
  const originalPath = window.location.pathname;
  const fetchVocabulary = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => [
      { id: 'HP:0001252', label: 'Hypotonia' },
      { id: 'HP:0001251', label: 'Ataxia' },
    ],
  });
  globalThis.fetch = fetchVocabulary;

  try {
    const send = jest.fn();
    render(<Composer sendMessage={send} />);

    const note = 'Mira Alder, MRN 90718426: hypotonia. No ataxia.';
    fireEvent.change(screen.getByTestId('multimodal-input'), {
      target: { value: note },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(send).not.toHaveBeenCalled();
    expect(
      screen.getByRole('textbox', { name: 'Note on this device' }),
    ).toHaveValue(note);
    const find = await screen.findByRole('button', {
      name: 'Find public phenotype terms',
    });
    await waitFor(() => expect(find).toBeEnabled());
    fireEvent.click(find);

    expect(
      screen.queryByRole('button', { name: 'Send selected terms' }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Hypotonia HP:0001252' }),
    );
    expect(
      screen.getByRole('checkbox', { name: 'Ataxia HP:0001251' }),
    ).not.toBeChecked();
    const preview = screen
      .getByRole('region', { name: 'Chat request preview' })
      .querySelector('p')?.textContent;
    fireEvent.click(
      screen.getByRole('button', { name: 'Send selected terms' }),
    );

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      role: 'user',
      parts: [{ type: 'text', text: preview }],
    });
    expect(preview).toContain('HP:0001252');
    expect(preview).not.toMatch(/Mira|Alder|90718426|HP:0001251/);
    expect(fetchVocabulary).toHaveBeenCalledTimes(1);
    expect(fetchVocabulary).toHaveBeenCalledWith('/api/public-phenotypes', {
      credentials: 'omit',
      signal: expect.any(AbortSignal),
    });
  } finally {
    globalThis.fetch = originalFetch;
    window.history.replaceState({}, '', originalPath);
  }
});
