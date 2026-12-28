"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { getInitData } from "@/lib/getInitData";

// Сторінки доступні без авторизації
const PUBLIC_PATHS = ["/login"];
const PUBLIC_PREFIXES = ["/accountant/sheet"];

const isPublicPath = (path: string | null) => {
  if (!path) return false;
  if (PUBLIC_PATHS.includes(path)) return true;
  return PUBLIC_PREFIXES.some((prefix) => path.startsWith(prefix));
};

export default function AuthGuard() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    // В режимі DEV — нічого не робимо
    if (process.env.NEXT_PUBLIC_DEV === "true") return;

    // Якщо ми вже на публічній сторінці — нічого не робимо
    if (isPublicPath(pathname)) return;

    // Перевіряємо чи є MiniApp
    const isMiniApp = Boolean(
      typeof window !== "undefined" && window.Telegram?.WebApp?.initData
    );
    if (isMiniApp) {
      console.log("[AuthGuard] MiniApp detected, skip");
      return;
    }

    // Перевіряємо наявність initData (localStorage / cookie)
    const initData = getInitData();
    console.log("[AuthGuard] pathname:", pathname, "| initData length:", initData?.length ?? 0);

    if (!initData) {
      console.log("[AuthGuard] No initData → redirect to /login");
      router.replace("/login");
    } else {
      console.log("[AuthGuard] initData OK, first 80 chars:", initData.slice(0, 80));
    }
  }, [pathname, router]);

  return null;
}
