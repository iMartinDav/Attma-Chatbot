import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import tailwind from '@tailwindcss/postcss';
import postcss from 'postcss';

import { GET as publicPhenotypes } from '@/app/api/public-phenotypes/route';

const target = process.argv[2];
if (!target) throw new Error('Provide an output directory.');

const output = resolve(target);
await mkdir(resolve(output, 'fonts'), { recursive: true });
const bundle = resolve(output, 'client.js');

execFileSync(
  process.execPath,
  [
    'build',
    'scripts/privacy-demo/client.tsx',
    '--outfile',
    bundle,
    '--target=browser',
    '--production',
    '--env=disable',
    '--define',
    'process.env.NODE_ENV="production"',
  ],
  { stdio: 'inherit' },
);

const digest = createHash('sha256').update(await readFile(bundle)).digest('hex');
const script = `client-${digest.slice(0, 16)}.js`;
await rename(bundle, resolve(output, script));

const css = await postcss([tailwind({ optimize: true })]).process(
  await readFile('app/globals.css', 'utf8'),
  { from: 'app/globals.css' },
);

await Promise.all([
  writeFile(
    resolve(output, 'index.html'),
    `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="See how Attma looks up public phenotypes without uploading your note.">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'">
  <link rel="stylesheet" href="./demo.css">
  <title>Private note demo | Attma</title>
</head>
<body>
  <main class="mx-auto w-full max-w-3xl space-y-8 px-4 py-10 sm:px-8 sm:py-16">
    <header class="space-y-3">
      <a href="https://chat.attma.bio/chat" class="text-sm font-medium text-primary-ink underline underline-offset-4">Open Attma Chatbot</a>
      <h1 class="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">Private note demo</h1>
      <p class="max-w-prose text-muted-foreground">Find public phenotype terms in a note without uploading it. Load the fictional example, select public terms, and preview the exact chat message. This demo makes no chat request.</p>
    </header>
    <div id="root" class="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6"></div>
    <noscript>Enable JavaScript to run the private note demo on this device.</noscript>
  </main>
  <script type="module" src="./${script}"></script>
</body>
</html>
`,
  ),
  writeFile(resolve(output, 'demo.css'), css.css),
  writeFile(
    resolve(output, 'public-phenotypes.json'),
    await publicPhenotypes().text(),
  ),
  copyFile('public/fonts/geist.woff2', resolve(output, 'fonts/geist.woff2')),
  copyFile(
    'public/fonts/geist-mono.woff2',
    resolve(output, 'fonts/geist-mono.woff2'),
  ),
]);
