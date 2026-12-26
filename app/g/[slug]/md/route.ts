import { library } from "../../../../lib/library.ts";
import { toMarkdown } from "../../../../lib/markdown.ts";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => library.map((g) => ({ slug: g.slug }));

/** Add .md to any guide's address to get this. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return new Response(toMarkdown(library.find((g) => g.slug === slug)!), { headers: { "content-type": "text/markdown; charset=utf-8" } });
}
