import { Search } from "../components/Search.tsx";
import { first100 } from "../lib/library.ts";

export default function NotFound() {
  return (
    <section>
      <h1>That guide isn&apos;t here</h1>
      <p className="lede">The link may have been cut off. Look the app up again and the agent writes a new one.</p>
      <Search names={first100.map((f) => f.name)} />
    </section>
  );
}
