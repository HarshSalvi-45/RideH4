"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, LogOut, Menu, X } from "lucide-react";
import { buttonClasses } from "@/components/ui/Button";
import { signOut } from "@/lib/auth/actions";
import { MEMBER_NAV, PUBLIC_NAV } from "@/lib/constants";
import { cn } from "@/utils/cn";
import { Container } from "./Container";
import { Logo } from "./Logo";

export type HeaderAccount = { name: string; isAdmin: boolean; unread: number } | null;

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/** Sticky navy header (design system 9.1). Shows account links when logged in. */
export function SiteHeader({ account }: { account: HeaderAccount }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const nav: { href: string; label: string }[] = account
    ? [...MEMBER_NAV, ...(account.isAdmin ? [{ href: "/admin", label: "Admin" }] : [])]
    : [...PUBLIC_NAV];

  const isActive = (href: string) => !href.includes("#") && (pathname === href || pathname.startsWith(`${href}/`));

  return (
    <header className="sticky top-0 z-50 border-b border-navy-800 bg-navy-900 text-white">
      <Container className="flex h-16 items-center gap-6">
        <Logo onDark />

        <nav aria-label="Main" className="ml-auto hidden items-center gap-6 lg:flex">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={cn(
                "py-2 text-[15px] font-medium text-gray-300 hover:text-white",
                isActive(item.href) && "text-white underline decoration-blue-500 decoration-2 underline-offset-8",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-2 lg:ml-0 lg:flex">
          {account ? (
            <>
              <Link
                href="/notifications"
                className="relative grid size-11 place-items-center rounded-md hover:bg-navy-800"
                aria-label={account.unread > 0 ? `Notifications, ${account.unread} unread` : "Notifications"}
              >
                <Bell aria-hidden="true" className="size-5" />
                {account.unread > 0 ? (
                  <span className="absolute top-1.5 right-1 min-w-5 rounded-full bg-blue-600 px-1 text-center text-[11px] leading-5 font-semibold">
                    {account.unread > 9 ? "9+" : account.unread}
                  </span>
                ) : null}
              </Link>
              <Link href="/profile" className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-navy-800" title={`${account.name}: your profile`}>
                <span className="grid size-8 place-items-center rounded-full bg-navy-700 text-[13px] font-semibold">
                  {initials(account.name)}
                </span>
                <span className="max-w-[12ch] truncate text-[15px] font-medium">{account.name.split(" ")[0]}</span>
              </Link>
              <form action={signOut}>
                <button type="submit" className={buttonClasses("ghost-on-dark", "md")}>
                  <LogOut aria-hidden="true" className="size-4" /> Log out
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className={buttonClasses("ghost-on-dark", "md")}>
                Log in
              </Link>
              <Link href="/register" className={buttonClasses("on-dark", "md")}>
                Sign up
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="relative ml-auto grid size-11 place-items-center rounded-md hover:bg-navy-800 lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-6" aria-hidden="true" /> : <Menu className="size-6" aria-hidden="true" />}
          {!open && account && account.unread > 0 ? (
            <span className="absolute top-2 right-2 size-2.5 rounded-full bg-blue-500" aria-hidden="true" />
          ) : null}
        </button>
      </Container>

      {open ? (
        <div id="mobile-menu" className="border-t border-navy-800 bg-navy-900 lg:hidden">
          <Container className="grid gap-1 py-4">
            {account ? (
              <p className="flex items-center gap-3 px-3 pb-3 text-gray-300">
                <span className="grid size-9 place-items-center rounded-full bg-navy-700 text-[13px] font-semibold text-white">
                  {initials(account.name)}
                </span>
                <span>
                  Logged in as <span className="font-semibold text-white">{account.name}</span>
                </span>
              </p>
            ) : null}
            {account ? (
              <>
                <Link href="/notifications" className="flex items-center justify-between rounded-md px-3 py-3 text-base font-medium text-gray-300 hover:bg-navy-800 hover:text-white">
                  Notifications
                  {account.unread > 0 ? (
                    <span className="rounded-full bg-blue-600 px-2 text-sm font-semibold text-white">{account.unread}</span>
                  ) : null}
                </Link>
                <Link href="/profile" className="rounded-md px-3 py-3 text-base font-medium text-gray-300 hover:bg-navy-800 hover:text-white">
                  Your profile
                </Link>
              </>
            ) : null}
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-3 text-base font-medium text-gray-300 hover:bg-navy-800 hover:text-white",
                  isActive(item.href) && "bg-navy-800 text-white",
                )}
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-3">
              {account ? (
                <form action={signOut} className="col-span-2">
                  <button type="submit" className={buttonClasses("outline-on-dark", "md", true)}>
                    <LogOut aria-hidden="true" className="size-4" /> Log out
                  </button>
                </form>
              ) : (
                <>
                  <Link href="/login" className={buttonClasses("outline-on-dark", "md", true)}>
                    Log in
                  </Link>
                  <Link href="/register" className={buttonClasses("on-dark", "md", true)}>
                    Sign up
                  </Link>
                </>
              )}
            </div>
          </Container>
        </div>
      ) : null}
    </header>
  );
}
