import type { Metadata } from 'next';
import Link from 'next/link';

import { PrivateNote } from '@/components/chat/private-note';

export const metadata: Metadata = {
  title: 'Private note demo | Attma',
  description:
    'See what Attma can look up while keeping your note in your browser.',
};

export default function PrivacyDemoPage() {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-4 py-10 sm:px-8 sm:py-16">
      <header className="space-y-3">
        <Link
          href="/chat"
          className="text-sm font-medium text-primary underline underline-offset-4"
        >
          Open Attma Chatbot
        </Link>
        <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
          Private note demo
        </h1>
        <p className="max-w-prose text-muted-foreground">
          Find public phenotype terms in a note without uploading the note.
          Start with the fictional example, then select terms to preview the
          exact chat message. This demo makes no chat request.
        </p>
      </header>
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">
        <PrivateNote />
      </div>
    </main>
  );
}
