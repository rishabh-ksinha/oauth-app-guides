import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideView } from "../../../components/GuideView.tsx";
import { compose } from "../../../lib/compose.ts";
import { unpack } from "../../../lib/pack.ts";

type Props = { params: Promise<{ pack: string }> };
const read = async ({ params }: Props) => unpack((await params).pack).then(compose).catch(() => null);

export async function generateMetadata(props: Props): Promise<Metadata> {
  const g = await read(props);
  return g ? { title: `${g.name}: ${g.headline}`, description: g.why, robots: { index: false } } : {};
}

/** A shared guide. Everything on the page comes out of the link itself. */
export default async function Page(props: Props) {
  const g = await read(props);
  if (!g) notFound();
  return <GuideView guide={g} />;
}
