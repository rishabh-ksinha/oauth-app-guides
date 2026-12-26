import { guideImage, size as chartSize } from "../../../components/chartImage.tsx";
import { library } from "../../../lib/library.ts";

export const alt = "A chart: how long until this app's customers can connect";
export const size = chartSize;
export const contentType = "image/png";
export const generateStaticParams = () => library.map((g) => ({ slug: g.slug }));
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return guideImage(library.find((g) => g.slug === slug)!);
}
