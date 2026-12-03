export function SetupNotice() {
  return (
    <div className="mx-auto my-16 max-w-lg rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-950">
      <h1 className="font-display text-xl font-bold">Almost there: connect Supabase</h1>
      <p className="mt-2">
        This app needs two settings: <code className="rounded bg-amber-100 px-1">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code className="rounded bg-amber-100 px-1">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>.
      </p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
        <li>
          <b>On Vercel:</b> Project → Settings → Environment Variables, add both, then Deployments → ⋯ →
          Redeploy.
        </li>
        <li>
          <b>On your computer:</b> put both in <code className="rounded bg-amber-100 px-1">.env.local</code> and
          restart <code className="rounded bg-amber-100 px-1">npm run dev</code>.
        </li>
      </ul>
    </div>
  );
}
