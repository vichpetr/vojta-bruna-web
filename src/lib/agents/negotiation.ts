/**
 * Obsah pro AI agenty na adresách běžných stránek: s `Accept: text/markdown` vrátí Worker
 * předgenerovaný markdown, jinak zůstává HTML. Obě podoby nesou `Vary: Accept`.
 */
export const HOME_LINK = [
  '</.well-known/ai-catalog.json>; rel="ai-catalog"; type="application/ai-catalog+json"',
  '</llms.txt>; rel="describedby"; type="text/plain"',
  '</>; rel="alternate"; type="text/markdown"',
].join(', ');

type Assets = { fetch(request: Request): Promise<Response> };

/** Cesta k předgenerovanému markdownu stránky, nebo null, když ho stránka nemá. */
export function markdownAsset(pathname: string): string | null {
  if (pathname === '/') return '/llms.txt';
  const match = /^\/(produkty|sluzby)\/([a-z0-9-]+)\/?$/.exec(pathname);
  return match ? `/${match[1]}/${match[2]}.md` : null;
}

/** Markdown jen na výslovné přání: zástupné typy z prohlížečů nestačí a HTML nesmí mít vyšší váhu. */
export function prefersMarkdown(accept: string | null): boolean {
  const quality = (type: string) => {
    for (const part of (accept ?? '').toLowerCase().split(',')) {
      const [name, ...params] = part.split(';').map((s) => s.trim());
      if (name !== type) continue;
      const q = params.find((p) => p.startsWith('q='));
      const value = q ? Number(q.slice(2)) : 1;
      return Number.isFinite(value) ? value : 0;
    }
    return 0;
  };
  const markdown = quality('text/markdown');
  return markdown > 0 && markdown >= quality('text/html');
}

export function withAgentHeaders(res: Response, pathname: string): Response {
  const out = new Response(res.body, res);
  const vary = out.headers.get('Vary');
  if (!/(^|,)\s*(accept|\*)\s*(,|$)/i.test(vary ?? '')) out.headers.append('Vary', 'Accept');
  if (pathname === '/') out.headers.set('Link', HOME_LINK);
  return out;
}

export async function respondForAgents(
  request: Request,
  assets: Assets | undefined,
  render: () => Promise<Response>,
): Promise<Response> {
  const url = new URL(request.url);
  const asset = markdownAsset(url.pathname);
  if (!asset || !['GET', 'HEAD'].includes(request.method)) return render();

  if (assets && prefersMarkdown(request.headers.get('Accept'))) {
    const markdown = await assets.fetch(new Request(new URL(asset, url), { method: request.method }));
    if (markdown.ok) {
      const out = withAgentHeaders(markdown, url.pathname);
      out.headers.set('Content-Type', 'text/markdown; charset=utf-8');
      // ETag patří souboru s markdownem, na adrese stránky by se pletl s HTML.
      out.headers.delete('ETag');
      return out;
    }
  }
  // Služby jsou předgenerované: původní požadavek zachová přesměrování na lomítko i odpovědi 304.
  if (assets && url.pathname.startsWith('/sluzby/')) {
    const page = await assets.fetch(request);
    if (page.status !== 404) return withAgentHeaders(page, url.pathname);
  }
  return withAgentHeaders(await render(), url.pathname);
}
