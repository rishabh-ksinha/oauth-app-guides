import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Live } from "../../components/Live.tsx";
import { findSaved, first100 } from "../../lib/library.ts";

export const metadata: Metadata = { title: "Writing the guide", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const app = String(q.app ?? "").trim().slice(0, 80);
  if (!app) redirect("/");
  const ready = q.fresh ? undefined : findSaved(app);
  if (ready) redirect(`/g/${ready.slug}`);
  return <Live app={app} names={first100.map((f) => f.name)} serverFirst={Boolean(process.env.PARALLEL_API_KEY)} />;
}
