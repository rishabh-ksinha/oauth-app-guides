import { guideImage, signImage, size as signSize } from "../../../components/signImage.tsx";
import { compose } from "../../../lib/compose.ts";
import { unpack } from "../../../lib/pack.ts";

export const alt = "A road sign: how long until this app's customers can connect";
export const size = signSize;
export const contentType = "image/png";
export default async function Image({ params }: { params: Promise<{ pack: string }> }) {
  const guide = await unpack((await params).pack).then(compose).catch(() => null);
  return guide ? guideImage(guide) : signImage("OAuth app guides", "That link isn't a guide.", []);
}
