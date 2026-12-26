import { compose } from "../../../../lib/compose.ts";
import { toMarkdown } from "../../../../lib/markdown.ts";
import { unpack } from "../../../../lib/pack.ts";

export async function GET(req: Request, { params }: { params: Promise<{ pack: string }> }) {
  try {
    const { pack } = await params;
    return new Response(toMarkdown(compose(await unpack(pack)), `${new URL(req.url).origin}/s/${pack}`), { headers: { "content-type": "text/markdown; charset=utf-8" } });
  } catch {
    return new Response("That link isn't a guide.\n", { status: 404 });
  }
}
