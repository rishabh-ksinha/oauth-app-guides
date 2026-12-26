import { libraryImage, size as chartSize } from "../components/chartImage.tsx";
import { library } from "../lib/library.ts";

export const alt = "A chart of apps and how long until any customer can connect";
export const size = chartSize;
export const contentType = "image/png";
export default function Image() {
  return libraryImage(["github", "xero", "google", "docusign"].map((s) => library.find((g) => g.slug === s)!));
}
