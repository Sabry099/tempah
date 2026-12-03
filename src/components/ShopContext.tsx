"use client";

import { createContext, useContext } from "react";
import type { Shop } from "@/lib/types";

type Ctx = {
  shop: Shop;
  setShop: (shop: Shop) => void;
  userEmail: string | null;
};

export const ShopContext = createContext<Ctx | null>(null);

export function useShop(): Ctx {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error("useShop must be used inside the dashboard");
  return ctx;
}
