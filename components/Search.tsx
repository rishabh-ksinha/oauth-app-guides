/** A plain form, so it works before any script loads. */
export function Search({ names, big, value }: { names: string[]; big?: boolean; value?: string }) {
  return (
    <form action="/live" className={big ? "search big" : "search"} role="search">
      <label htmlFor="app">App name or website</label>
      <div>
        <input id="app" name="app" required minLength={1} maxLength={80} list="apps" defaultValue={value} placeholder="Procore, or getjobber.com" autoComplete="off" spellCheck={false} />
        <button type="submit">Get the guide</button>
      </div>
      <datalist id="apps">{names.map((n) => <option key={n} value={n} />)}</datalist>
    </form>
  );
}
