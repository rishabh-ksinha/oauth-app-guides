import { Search } from "../components/Search.tsx";
import { first100 } from "../lib/library.ts";

export default function NotFound() {
  return (
    <div className="lost">
      <h1>That guide isn&apos;t here</h1>
      <p>If somebody sent you the link, part of it may have been cut off. Look the app up again and the agent writes a new one.</p>
      <Search names={first100.map((f) => f.name)} />
    </div>
  );
}
