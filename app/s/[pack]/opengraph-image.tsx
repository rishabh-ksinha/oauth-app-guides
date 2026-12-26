import { guideImage, chartImage, size as chartSize } from "../../../components/chartImage.tsx";
import { compose } from "../../../lib/compose.ts";
import { unpack } from "../../../lib/pack.ts";

export const alt = "A chart: how long until this app's customers can connect";
export const size = chartSize;
export const contentType = "image/png";
export default async function Image({ params }: { params: Promise<{ pack: string }> }) {
  const guide = await unpack((await params).pack).then(compose).catch(() => null);
  return guide ? guideImage(guide) : chartImage("OAuth app guides", "That link isn't a guide.", []);
}
