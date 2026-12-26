import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideView } from "../../../components/GuideView.tsx";
import { library } from "../../../lib/library.ts";

export const dynamicParams = false;
export const generateStaticParams = () => library.map((g) => ({ slug: g.slug }));
type Props = { params: Promise<{ slug: string }> };
const find = async ({ params }: Props) => { const { slug } = await params; return library.find((g) => g.slug === slug); };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const g = await find(props);
  return g ? { title: `${g.name}: ${g.headline}`, description: g.why } : {};
}

export default async function Page(props: Props) {
  const g = await find(props);
  if (!g) notFound();
  return <GuideView guide={g} />;
}
