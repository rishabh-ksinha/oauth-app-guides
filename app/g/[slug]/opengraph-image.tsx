import { guideImage, size as signSize } from "../../../components/signImage.tsx";
import { library } from "../../../lib/library.ts";

export const alt = "A road sign: how long until this app's customers can connect";
export const size = signSize;
export const contentType = "image/png";
export const generateStaticParams = () => library.map((g) => ({ slug: g.slug }));
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return guideImage(library.find((g) => g.slug === slug)!);
}
