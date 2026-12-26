import { libraryImage, size as signSize } from "../components/signImage.tsx";
import { library } from "../lib/library.ts";

export const alt = "A road sign listing apps and how long until any customer can connect";
export const size = signSize;
export const contentType = "image/png";
export default function Image() {
  return libraryImage(["github", "xero", "google", "docusign"].map((s) => library.find((g) => g.slug === s)!));
}
