// Runs supabase/schema.sql in an in-memory Postgres (PGlite) with Supabase's auth stubbed,
// then checks the security rules and order logic. Run with: npm run test:db
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const schema = readFileSync(process.argv[2] ?? new URL("../schema.sql", import.meta.url), "utf8");
const db = new PGlite();

let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`);
  if (!cond) failures++;
};
const expectHint = async (fn, hint, msg) => {
  try {
    await fn();
    ok(false, `${msg} (no error thrown)`);
    return null;
  } catch (e) {
    ok(e.hint === hint, `${msg} -> hint=${e.hint} detail=${e.detail ?? ""}`);
    return e;
  }
};
const expectError = async (fn, re, msg) => {
  try {
    await fn();
    ok(false, `${msg} (no error thrown)`);
  } catch (e) {
    ok(re.test(e.message), `${msg} -> "${e.message}"`);
  }
};

// Supabase stubs
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);
const v1 = schema.replace(/-- v2 \(safe to re-run\)[\s\S]*?order_items_menu_item_idx[^\n]*\n/, "");
if (v1 === schema) throw new Error("could not build v1 schema for upgrade test");
await db.exec("set check_function_bodies = off;\n" + v1 + "\nset check_function_bodies = on;");
await db.exec(schema); // upgrade in place
// No blanket grants here: the schema must grant exactly what the app needs (like a new Supabase project).
// run twice to verify re-runnable
await db.exec(schema);
ok(true, "schema upgrades from v1 and re-applies without error");

const OWNER = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
await db.exec(`insert into auth.users values ('${OWNER}'), ('${OTHER}')`);

async function as(role, sub, fn) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${sub ?? ""}', false); set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role;`);
  }
}

// anon (customers) must be able to read shops and menus for the public shop page
const anonShops = await as("anon", null, () => db.query(`select count(*)::int as n from public.shops`).then((r) => r.rows[0].n));
ok(anonShops === 0, "anon can read the shops table (empty so far)");
await expectError(
  () => as("anon", null, () => db.query(`select * from public.orders`)),
  /permission denied/,
  "anon has no table access to orders at all",
);

// owner creates shop + menu
const shop = await as("authenticated", OWNER, async () => {
  const r = await db.query(
    `insert into public.shops (slug, name, whatsapp, payment_info) values ('kuih-mak-yah', 'Kuih Mak Yah', '60123456789', 'DuitNow 0123456789') returning *`,
  );
  return r.rows[0];
});
ok(shop.owner_id === OWNER, "owner_id defaults to auth.uid()");

await expectError(
  () => as("authenticated", OTHER, () => db.query(`insert into public.shops (slug, name, owner_id) values ('evil', 'x', '${OWNER}')`)),
  /row-level security|duplicate/,
  "user cannot create a shop owned by someone else",
);
await expectError(
  () => as("authenticated", OTHER, () => db.query(`insert into public.shops (slug, name) values ('dashboard', 'x')`)),
  /check constraint/,
  "reserved slug rejected",
);

const items = await as("authenticated", OWNER, async () => {
  const r = await db.query(`
    insert into public.menu_items (shop_id, name, unit, price_cents, available) values
      ('${shop.id}', 'Kuih Lapis', '10 pcs', 1000, true),
      ('${shop.id}', 'Onde-onde', '10 pcs', 800, true),
      ('${shop.id}', 'Seri Muka', 'per tray', 4500, false)
    returning id, name`);
  return Object.fromEntries(r.rows.map((x) => [x.name, x.id]));
});

await expectError(
  () => as("authenticated", OTHER, () => db.query(`insert into public.menu_items (shop_id, name, price_cents) values ('${shop.id}', 'Hack', 1)`)),
  /row-level security/,
  "other user cannot add to someone else's menu",
);
const upd = await as("authenticated", OTHER, () => db.query(`update public.menu_items set price_cents = 1 where shop_id = '${shop.id}'`));
ok(upd.affectedRows === 0, "other user cannot change prices");

// anon places an order
const today = (await db.query(`select (now() at time zone 'Asia/Kuala_Lumpur')::date::text as d`)).rows[0].d;
const placeOrder = (overrides = {}) => {
  const a = {
    slug: "kuih-mak-yah",
    name: "Aminah",
    phone: "012-345 6789",
    date: today,
    time: "5pm",
    method: "pickup",
    address: null,
    notes: "less sweet pls",
    items: [
      { id: items["Kuih Lapis"], qty: 2 },
      { id: items["Onde-onde"], qty: 3, price_cents: 1 },
    ],
    ...overrides,
  };
  return as("anon", null, () =>
    db.query(`select public.place_order($1,$2,$3,$4::date,$5,$6,$7,$8,$9::jsonb) as r`, [
      a.slug, a.name, a.phone, a.date, a.time, a.method, a.address, a.notes, JSON.stringify(a.items),
    ]),
  ).then((r) => r.rows[0].r);
};

const o1 = await placeOrder();
ok(o1.order_no === 1 && o1.total_cents === 2 * 1000 + 3 * 800, `order #1 total uses server prices (${o1.total_cents})`);
const o2 = await placeOrder({ name: "Ben" });
ok(o2.order_no === 2, "order numbers are sequential");

await expectError(() => placeOrder({ items: [{ id: items["Seri Muka"], qty: 1 }] }), /sold out/, "sold-out item rejected");
await expectError(() => placeOrder({ items: [] }), /empty/, "empty order rejected");
await expectError(() => placeOrder({ items: [{ id: items["Kuih Lapis"], qty: 0 }] }), /quantity/, "qty 0 rejected");
await expectError(() => placeOrder({ items: [{ id: items["Kuih Lapis"], qty: "abc" }] }), /quantity/, "non-numeric qty rejected");
await expectError(() => placeOrder({ items: [{ id: "not-a-uuid", qty: 1 }] }), /no longer on the menu/, "bad item id rejected");
await expectError(() => placeOrder({ date: "2020-01-01" }), /date/, "past date rejected");
await expectError(() => placeOrder({ method: "delivery", address: "  " }), /address/, "delivery without address rejected");
await expectError(() => placeOrder({ phone: "abc" }), /phone/, "bad phone rejected");
await expectError(() => placeOrder({ slug: "nope" }), /Shop not found/, "unknown shop rejected");

const after = await as("anon", null, () => db.query(`select count(*)::int as n from public.orders`).then((r) => r.rows[0].n).catch(() => 0));
ok(after === 0, "anon cannot read orders table");
const afterItems = await as("anon", null, () => db.query(`select count(*)::int as n from public.order_items`).then((r) => r.rows[0].n).catch(() => 0));
ok(afterItems === 0, "anon cannot read order_items table");
await expectError(
  () => as("anon", null, () => db.query(`insert into public.orders (shop_id, order_no, customer_name, customer_phone, fulfil_date, fulfil_method, total_cents) values ('${shop.id}', 99, 'x', '0123456789', now(), 'pickup', 0)`)),
  /row-level security|permission denied/,
  "anon cannot insert orders directly",
);
const realCount = (await db.query(`select count(*)::int as n from public.orders`)).rows[0].n;
ok(realCount === 2, "failed orders left nothing behind (transaction rolled back)");

const otherSees = await as("authenticated", OTHER, () => db.query(`select count(*)::int as n from public.orders`).then((r) => r.rows[0].n));
ok(otherSees === 0, "another seller cannot see this shop's orders");
const ownerSees = await as("authenticated", OWNER, () => db.query(`select count(*)::int as n from public.orders`).then((r) => r.rows[0].n));
ok(ownerSees === 2, "owner sees their orders");
const ownerItems = await as("authenticated", OWNER, () => db.query(`select count(*)::int as n from public.order_items`).then((r) => r.rows[0].n));
ok(ownerItems === 4, "owner sees order items");
const upd2 = await as("authenticated", OWNER, () => db.query(`update public.orders set status = 'confirmed', paid = true where id = '${o1.id}'`));
ok(upd2.affectedRows === 1, "owner can update status/paid");
const upd3 = await as("authenticated", OTHER, () => db.query(`update public.orders set status = 'cancelled' where id = '${o1.id}'`));
ok(upd3.affectedRows === 0, "other seller cannot update orders");

const pub = await as("anon", null, () => db.query(`select public.get_order_public($1) as r`, [o1.id]).then((r) => r.rows[0].r));
ok(pub.order_no === 1 && pub.status === "confirmed" && pub.paid === true && pub.items.length === 2 && pub.items[0].name === "Kuih Lapis", "customer can view their order by id");
ok(pub.shop.payment_info === "DuitNow 0123456789", "order view includes payment info");
const none = await as("anon", null, () => db.query(`select public.get_order_public($1) as r`, ["33333333-3333-3333-3333-333333333333"]).then((r) => r.rows[0].r));
ok(none === null, "unknown order id returns null");


// ── v2: error hints
await expectHint(() => placeOrder({ items: [{ id: items["Seri Muka"], qty: 1 }] }), "sold_out", "sold-out error has hint");
await expectHint(() => placeOrder({ phone: "x" }), "phone_invalid", "phone error has hint");

// ── v2: daily limits
const plusDays = async (n) => (await db.query(`select ((now() at time zone 'Asia/Kuala_Lumpur')::date + ${n})::text as d`)).rows[0].d;
const d3 = await plusDays(3);
await as("authenticated", OWNER, () => db.query(`update public.menu_items set daily_limit = 5 where id = '${items["Onde-onde"]}'`));
const avail0 = await as("anon", null, () => db.query(`select public.get_availability('kuih-mak-yah', $1::date) as r`, [d3]).then((r) => r.rows[0].r));
ok(avail0[items["Onde-onde"]] === 5 && !(items["Kuih Lapis"] in avail0), `availability starts at limit, unlimited items omitted (${JSON.stringify(avail0)})`);
const l1 = await placeOrder({ date: d3, items: [{ id: items["Onde-onde"], qty: 3 }] });
ok(l1.total_cents === 2400, "order within limit accepted");
const avail1 = await as("anon", null, () => db.query(`select public.get_availability('kuih-mak-yah', $1::date) as r`, [d3]).then((r) => r.rows[0].r));
ok(avail1[items["Onde-onde"]] === 2, "availability goes down after an order");
const limErr = await expectHint(() => placeOrder({ date: d3, items: [{ id: items["Onde-onde"], qty: 3 }] }), "limit_reached", "order over the daily limit rejected");
ok(limErr && JSON.parse(limErr.detail).left === 2, "limit error says how many are left");
await expectHint(
  () => placeOrder({ date: d3, items: [{ id: items["Onde-onde"], qty: 2 }, { id: items["Onde-onde"], qty: 1 }] }),
  "limit_reached",
  "same item split across two lines still counts toward the limit",
);
const d4 = await plusDays(4);
const l2 = await placeOrder({ date: d4, items: [{ id: items["Onde-onde"], qty: 5 }] });
ok(l2.order_no > 0, "limit is per day: another date has its own 5");
await as("authenticated", OWNER, () => db.query(`update public.orders set status = 'cancelled' where id = '${l1.id}'`));
const avail2 = await as("anon", null, () => db.query(`select public.get_availability('kuih-mak-yah', $1::date) as r`, [d3]).then((r) => r.rows[0].r));
ok(avail2[items["Onde-onde"]] === 5, "cancelled orders free up the limit");
const anonMenu = await as("anon", null, () => db.query(`select count(*)::int as n from public.menu_items where shop_id = '${shop.id}'`).then((r) => r.rows[0].n));
ok(anonMenu === 3, "anon can read the menu for the shop page");
await expectError(
  () => as("authenticated", OWNER, () => db.query(`update public.menu_items set daily_limit = 0 where id = '${items["Onde-onde"]}'`)),
  /check constraint/,
  "daily limit must be at least 1",
);
await as("authenticated", OWNER, () => db.query(`update public.menu_items set daily_limit = null`));

// ── v2: order cutoff ("order by 8pm the day before")
await as("authenticated", OWNER, () => db.query(`update public.shops set order_cutoff = '20:00'`));
const cutErr = await expectHint(() => placeOrder({ date: today }), "cutoff_passed", "same-day order rejected when shop has a cutoff");
ok(cutErr && JSON.parse(cutErr.detail).cutoff === "20:00", "cutoff error includes the cutoff time");
const d2 = await plusDays(2);
const c1 = await placeOrder({ date: d2 });
ok(c1.order_no > 0, "order two days ahead is fine with a cutoff");
await as("authenticated", OWNER, () => db.query(`update public.shops set order_cutoff = null`));
const c2 = await placeOrder({ date: today });
ok(c2.order_no > 0, "without a cutoff, same-day orders are allowed");

await as("authenticated", OWNER, () => db.query(`update public.shops set accepting_orders = false`));
await expectError(() => placeOrder(), /not taking orders/, "closed shop rejects orders");

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
