export function SetupNotice() {
  return (
    <div className="mx-auto my-16 max-w-lg rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-950">
      <h1 className="font-display text-xl font-bold">Almost there: connect Supabase</h1>
      <p className="mt-2">
        Copy <code className="rounded bg-amber-100 px-1">.env.example</code> to{" "}
        <code className="rounded bg-amber-100 px-1">.env.local</code> and fill in your Supabase
        project URL and publishable (anon) key, then restart the dev server. See the README.
      </p>
    </div>
  );
}
