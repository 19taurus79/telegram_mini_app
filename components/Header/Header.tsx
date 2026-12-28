"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useCallback } from 'react';
import { getUserByinitData, requestDataUpdate } from "@/lib/api";
import { getInitData } from "@/lib/getInitData";
import css from "./Header.module.css";
import Link from "next/link";
import { useInitData } from "@/store/InitData";
import { useUser } from "@/store/User";
import { useDelivery } from "@/store/Delivery";
import { useUnmappedCount } from "@/hooks/useUnmappedCount";
import { useTheme } from "@/store/Theme";
import { Sun, Moon, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";

function Header() {
  const headerRef = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const router = useRouter();

  const [menuOpen, setMenuOpen] = useState(false);
  const initData = useInitData((state) => state.initData);
  const setInitData = useInitData((state) => state.setInitData);
  const userData = useUser((state) => state.userData);
  const setUserData = useUser((state) => state.setUserData);
  
  const [isMounted, setIsMounted] = useState(false);
  const [actualTheme, setActualTheme] = useState<'light' | 'dark'>('dark');
  const { toggleTheme } = useTheme();
  const unmappedCount = useUnmappedCount();

  useEffect(() => {
    setIsMounted(true);
    setActualTheme((document.documentElement.getAttribute('data-theme') as 'light' | 'dark') || 'dark');
    
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.attributeName === 'data-theme') {
          setActualTheme((document.documentElement.getAttribute('data-theme') as 'light' | 'dark') || 'dark');
        }
      }
    });
    observer.observe(document.documentElement, { attributes: true });
    return () => observer.disconnect();
  }, []);
  
  const { delivery } = useDelivery();
  const deliveryCount = isMounted ? (delivery?.length || 0) : 0;
  const addressFixCount = isMounted ? unmappedCount : 0;
  const [isVibrating, setIsVibrating] = useState(false);

  useEffect(() => {
    if (deliveryCount > 0) {
      setIsVibrating(true);
      const timer = setTimeout(() => setIsVibrating(false), 400);
      return () => clearTimeout(timer);
    }
  }, [deliveryCount]);

  const updateHeaderHeight = useCallback(() => {
    if (headerRef.current) {
      const height = headerRef.current.offsetHeight;
      document.documentElement.style.setProperty(
        "--header-height",
        `${height}px`
      );
    }
  }, []);

  useEffect(() => {
    updateHeaderHeight();
    window.addEventListener("resize", updateHeaderHeight);
    return () => {
      window.removeEventListener("resize", updateHeaderHeight);
    };
  }, [pathname, updateHeaderHeight]);

  useEffect(() => {
    const timer = setTimeout(() => {
      updateHeaderHeight();
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [menuOpen, updateHeaderHeight]);

  useEffect(() => {
    const isDev = process.env.NEXT_PUBLIC_DEV === "true";
    if (isDev) {
      setInitData(
        "user=%7B%22id%22%3A548019148%2C%22first_name%22%3A%22%D0%A1%D0%B5%D1%80%D0%B3%D0%B5%D0%B9%22%2C%22last_name%22%3A%22%D0%9E%D0%BD%D0%B8%D1%89%D0%B5%D0%BD%D0%BA%D0%BE%22%2C%22username%22%3A%22OnyshchenkoSergey%22%2C%22language_code%22%3A%22uk%22%2C%22allows_write_to_pm%22%3Atrue%2C%22photo_url%22%3A%22https%3A%5C%2F%5C%2Ft.me%5C%2Fi%5C%2Fuserpic%5C%2F320%5C%2Fqf0qiya3lYZumE5ExiC55ONcmy-5vzP6pZzzBMV92vw.svg%22%7D&chat_instance=2337466967032439365&chat_type=private&auth_date=1756120426&signature=mdGQ7UJyhhHYjP3-AsE5tn6HFTGP2LGh1Y_DRkgQTZAkmAHy-pYlqcRtJXHxUrK15v0-Y6sp3ktT2rMwszthDA&hash=b2e3a2aa200dd954538a7d65de4dafeab9f4967ca7381bd2d8a746d4d28ad0a9"
      );
    } else if (
      typeof window !== "undefined" &&
      window.Telegram?.WebApp?.initData
    ) {
      setInitData(window.Telegram.WebApp.initData);
    } else {
      // Браузер (не Mini App) — читаємо з localStorage / cookie (після Widget-авторизації)
      setInitData(getInitData());
    }
  }, [setInitData]);

  useEffect(() => {
    const fetchUser = async () => {
      const isDev = process.env.NEXT_PUBLIC_DEV === "true";
      try {
        if (initData) {
          const user = await getUserByinitData(initData);
          setUserData(user);
        }
      } catch (error: unknown) {
        const status = (error as { response?: { status?: number; data?: unknown } }).response?.status;
        if (status === 401 || status === 403) {
          console.error("Auth error:", status);
          // В dev-режимі не перенаправляємо на логін
          if (isDev) {
            console.warn("[Header] Dev mode: ignoring auth error, staying on page");
            return;
          }
          setInitData("");
          // Якщо ми не в Mini App, чистимо localStorage, бо initData може бути невалідним
          if (typeof window !== "undefined" && !window.Telegram?.WebApp?.initData) {
            localStorage.removeItem("telegram_init_data");
          }
          if (pathname !== "/login" && !pathname?.startsWith("/accountant/sheet")) {
            router.replace("/login");
          }
        }
      }
    };
    fetchUser();
  }, [initData, setUserData, pathname, router, setInitData]);


  const handleNavClick = () => {
    setMenuOpen(false);
  };

  const [isRequestingUpdate, setIsRequestingUpdate] = useState(false);

  const handleRequestUpdate = async () => {
    if (isRequestingUpdate) return;
    if (!initData) {
      toast.error("Помилка авторизації. Спробуйте оновити сторінку.");
      return;
    }
    setIsRequestingUpdate(true);
    try {
      const res = await requestDataUpdate(initData);
      if (res.success) {
        toast.success(res.message || "Запит надіслано адміністраторам!");
        setMenuOpen(false);
      } else {
        toast.error(res.message || "Не вдалося надіслати запит");
      }
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err as Error)?.message ||
        "Помилка при надсиланні запиту";
      toast.error(message);
    } finally {
      setIsRequestingUpdate(false);
    }
  };

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  };

  if (pathname === '/login' || pathname?.startsWith('/accountant/sheet')) {
    return null;
  }

  return (
    <header className={css.header} ref={headerRef}>
      <Link href="/" className={css.logoWrapper}>
        <div className={css.logoIcon}>
          <svg viewBox="0 0 100 100" className={css.sprout}>
            <circle cx="50" cy="50" r="45" fill="#80b435" />
            <path d="M50 80 Q50 40 70 30 M50 80 Q50 50 30 40" stroke="white" strokeWidth="6" fill="none" strokeLinecap="round" />
            <path d="M50 70 L50 85" stroke="#facc15" strokeWidth="4" strokeLinecap="round" />
          </svg>
        </div>
        <div className={css.logoText}>
          <span className={css.brand}>ЕРІДОН</span>
          <span className={css.branch}>ХАРКІВ</span>
        </div>
        {userData?.is_guest && <span className={css.guestBadge}>Лише читання</span>}
      </Link>

      {isMounted && (
        <button
          className={css.themeToggle}
          onClick={toggleTheme}
          aria-label="Toggle theme"
          title="Toggle theme"
        >
          {actualTheme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      )}

      <button
        className={css.navToggle}
        onClick={() => {
          setMenuOpen((prev) => !prev);
        }}
        aria-label="Toggle navigation"
      >
        ☰
      </button>


      <nav className={`${css.nav} ${menuOpen ? css.navOpen : ""}`}>
        <ul className={css.navList}>
          <li>
            <Link href="/" onClick={handleNavClick} className={isActive('/') ? css.activeLink : ''}>
              Головна
            </Link>
          </li>
          <li>
            <Link href="/remains" onClick={handleNavClick} className={isActive('/remains') ? css.activeLink : ''}>
              Залишки на нашому складі
            </Link>
          </li>
          <li>
            <Link href="/av_stock" onClick={handleNavClick} className={isActive('/av_stock') ? css.activeLink : ''}>
              Залишки на інших складах
            </Link>
          </li>
          <li>
            <Link href="/orders" onClick={handleNavClick} className={isActive('/orders') ? css.activeLink : ''}>
              Заявки
            </Link>
          </li>
          <li>
            <Link href="/address_fix" onClick={handleNavClick} className={`${css.deliveryLinkWrapper} ${isActive('/address_fix') ? css.activeLink : ''}`}>
              📍 Уточнення адреси
              {addressFixCount > 0 && (
                <div className={css.badgeDanger}>{addressFixCount}</div>
              )}
            </Link>
          </li>
          <li>
            <Link 
              href="/delivery" 
              onClick={handleNavClick}
              className={`${isVibrating ? css.vibrate : ''} ${css.deliveryLinkWrapper} ${isActive('/delivery') ? css.activeLink : ''}`}
            >
              Доставка
              {deliveryCount > 0 && (
                <div className={css.badge}>{deliveryCount}</div>
              )}
            </Link>
          </li>
          <li>
            <Link href="/events" onClick={handleNavClick} className={isActive('/events') ? css.activeLink : ''}>
              Події
            </Link>
          </li>
          <li>
            <Link href="/tasks" onClick={handleNavClick} className={isActive('/tasks') ? css.activeLink : ''}>
              Задачи
            </Link>
          </li>
          {userData?.is_admin && (
            <>
              <li>
                <Link href="/analytics" onClick={handleNavClick} className={isActive('/analytics') ? css.activeLink : ''}>
                  Аналітика заявок
                </Link>
              </li>
              {!userData?.is_guest && (
                <>
                  <li>
                    <Link href="/bi" onClick={handleNavClick} className={isActive('/bi') ? css.activeLink : ''}>
                      Замовити товар
                    </Link>
                  </li>
                  <li>
                    <Link href="/admin/upload" onClick={handleNavClick} className={isActive('/admin/upload') ? css.activeLink : ''}>
                      Завантажити дані
                    </Link>
                  </li>
                  <li>
                    <Link href={`${process.env.NEXT_PUBLIC_URL_API}/admin/`} target="_blank" onClick={handleNavClick}>
                      База даних
                    </Link>
                  </li>
                </>
              )}
              <li>
                <Link href="/map" onClick={handleNavClick} className={isActive('/map') ? css.activeLink : ''}>
                  Мапа
                </Link>
              </li>
            </>
          )}
          {!userData?.is_guest && (
            <li className={css.updateNavItem}>
              <button
                type="button"
                onClick={handleRequestUpdate}
                disabled={isRequestingUpdate}
                className={css.updateBtn}
              >
                <RefreshCw size={18} className={isRequestingUpdate ? css.spinning : ""} />
                <span>{isRequestingUpdate ? "Надсилаємо..." : "Потрібне оновлення"}</span>
              </button>
            </li>
          )}
        </ul>
      </nav>
    </header>
  );
}

export default Header;