import index from '@/lib/rare-disease/data/hpo-index.json';

export const dynamic = 'force-static';

/** Public vocabulary only. This endpoint never receives note text or search terms. */
export function GET() {
  return Response.json(
    index.terms.map((id, i) => ({ id, label: index.names[i] })),
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
