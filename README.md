# Tempah 🧁

**Orders for home food sellers.** One order link for customers, one tidy list for the seller.

Built for **ILMUcode: Jom Bina 2026** for **my mum**, who sells _[kuih / cakes / lauk]_ from home and was losing orders in the family WhatsApp group.

> **Live:** https://YOUR-APP.vercel.app · **Demo shop:** https://YOUR-APP.vercel.app/YOUR-SHOP

## The problem

Home sellers take orders over WhatsApp. Orders get buried under stickers and "good morning" messages. Nobody knows who has paid. The night before, the seller scrolls back through 200 messages to count how many kuih lapis to make.

## What Tempah does

| For customers | For the seller |
| --- | --- |
| Open the shop link, tap + on what they want | Every order in one list, sorted by pickup date |
| Pick pickup or delivery, a date and a time | **Prep list**: adds up how many of each item to make for a day |
| See payment details (DuitNow / bank) right away | One tap to mark paid, see who still owes money |
| One tap to send the order to the seller on WhatsApp | Pre-written WhatsApp messages: confirmation, ready for pickup, thank you |
| A status page to check if the order is confirmed or ready | New orders pop up live with a ding |
| Sees how many are left ("only 3 Seri Muka left for Sat") | **Daily limits** per item ("max 50 kuih lapis a day") so she's never overbooked |
| Can't order too late for tomorrow | **Order cutoff** ("order by 8pm the day before") |
| **Bahasa Melayu or English**, one tap | Same: the whole dashboard works in BM |
| | Mark items sold out, close the shop for holidays, QR code for the stall |
| | Add to home screen: opens like a normal app on her phone |

## How we built it

ILMUcode is our main build tool. Where we used another AI tool, and why, is logged in [AI-TOOLS.md](AI-TOOLS.md).

## Tech

- **Next.js 16** (App Router, TypeScript, Tailwind CSS 4) on **Vercel**
- **Supabase** (Postgres, Auth, Realtime)
- Security lives in the database, not the browser:
  - Row Level Security: a seller can only ever see their own orders.
  - Customers can't read or write tables directly. They go through one Postgres function, `place_order()`, which looks prices up from the menu (so nobody can edit the price in the browser), rejects sold-out items, past dates, late orders and anything over the daily limit, and numbers orders per shop inside a transaction.
  - Errors come back with a code, so customers see them in their own language.
  - See [`supabase/schema.sql`](supabase/schema.sql). 45 automated tests check these rules: `npm run test:db`.

## Setup (about 10 minutes)

1. **Create a Supabase project** at [supabase.com](https://supabase.com) (choose the Singapore region).
2. **Create the database:** open _SQL Editor → New query_, paste all of [`supabase/schema.sql`](supabase/schema.sql), click **Run**. The file is safe to run again, so after pulling a newer version just paste and run it again to upgrade.
3. **Auth settings:** go to _Authentication → Sign In / Providers → Email_ and **turn off "Confirm email"**, so sellers can log in right after signing up. If you keep it on, set _Authentication → URL Configuration → Site URL_ to your Vercel URL.
4. **Env vars:** copy `.env.example` to `.env.local` and fill in your values from Supabase (_Connect_ button, or _Project Settings → API Keys_):
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...   # or the legacy anon key
   ```
5. Run it:
   ```bash
   npm install
   npm run dev
   ```
   Open http://localhost:3000 and choose **Set up my shop**.

## Deploy to Vercel

1. Push this folder to a GitHub repo.
2. In [vercel.com](https://vercel.com): _Add New → Project →_ import the repo.
3. Add the same two environment variables under _Environment Variables_, then click **Deploy**.
4. Every `git push` redeploys automatically.

## Project layout

```
src/app/page.tsx              landing page
src/app/login/                seller sign up / log in
src/app/dashboard/            seller area: orders, prep list, menu, shop settings
src/app/[slug]/               public shop + order form (the link you share)
src/app/o/[id]/               customer's order confirmation / status page
src/lib/                      Supabase client, formatting, types
supabase/schema.sql           tables, security rules, place_order()
```
