"use client";

/**
 * Site header: brand, navigation links, and the signed-in user with a Log out button.
 *
 * Responsive behaviour: when everything fits on one line, the menu is shown inline
 * (`is-wide` class). When it does not fit, the menu becomes a popover opened by the
 * "Menu" button. The effect below measures the real content width (rather than
 * using a fixed breakpoint) and re-checks whenever the header resizes.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef } from "react";
import { useAuth } from "@/components/AuthProvider";
import { PERMISSIONS } from "@/lib/api";

/** `permission`: only shown to users whose role grants it. */
const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", permission: PERMISSIONS.READ_REQUESTS },
  { href: "/requests", label: "Requests", permission: PERMISSIONS.READ_REQUESTS },
  { href: "/users", label: "Users", permission: PERMISSIONS.MANAGE_USERS },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, can, logout } = useAuth();
  const visibleItems = user ? NAV_ITEMS.filter((item) => can(item.permission)) : [];
  const menuId = useId();
  const headerRef = useRef(null);
  const innerRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    if (!header || !inner || !menu) return;

    let rafId = 0;

    // Measure with the menu laid out inline ("is-measuring" hides it visually
    // meanwhile), then switch to the popover menu if the content overflows.
    const syncLayout = () => {
      const wasOpen = menu.hasAttribute("popover") && menu.matches(":popover-open");

      header.classList.add("is-measuring", "is-wide");
      menu.removeAttribute("popover");

      const fitsInline = inner.scrollWidth <= inner.clientWidth;

      if (fitsInline) {
        header.classList.add("is-wide");
      } else {
        header.classList.remove("is-wide");
        menu.setAttribute("popover", "auto");
        if (wasOpen) {
          try {
            menu.showPopover();
          } catch {
            // Ignore if popover cannot be reopened during transition
          }
        }
      }

      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        header.classList.remove("is-measuring");
      });
    };

    syncLayout();

    const observer = new ResizeObserver(() => {
      syncLayout();
    });
    observer.observe(header);
    observer.observe(menu);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
    // Re-measure when the user logs in or out, since the menu contents change.
  }, [user]);

  /** Closes the popover menu after a link is chosen on narrow screens. */
  function handleNavClick() {
    const menu = menuRef.current;
    if (menu && menu.hasAttribute("popover") && menu.matches(":popover-open")) {
      menu.hidePopover();
    }
  }

  return (
    <header ref={headerRef} className="site-header is-wide">
      <div ref={innerRef} className="header-inner">
        <Link href="/dashboard" className="brand-link" onClick={handleNavClick}>
          <span className="brand-mark" aria-hidden="true">
            RMS
          </span>
          <span>Request Management</span>
        </Link>

        <nav className="site-nav" aria-label="Primary">
          <button
            type="button"
            className="menu-button"
            popoverTarget={menuId}
            popoverTargetAction="toggle"
            aria-controls={menuId}
          >
            Menu
          </button>

          <ul ref={menuRef} id={menuId} className="site-menu">
            {visibleItems.map((item) => {
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="nav-link"
                    aria-current={isActive ? "page" : undefined}
                    onClick={handleNavClick}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            {user ? (
              <li className="user-menu">
                <span className="user-name">
                  {user.name}
                  <span className="user-role">{user.role}</span>
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    handleNavClick();
                    logout();
                  }}
                >
                  Log out
                </button>
              </li>
            ) : null}
          </ul>
        </nav>
      </div>
    </header>
  );
}
