"use client";

import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useTransition, type ComponentProps, type ReactNode } from "react";

type Navigate = (href: string, options?: { replace?: boolean }) => void;

const NavigationContext = createContext<Navigate | null>(null);

/**
 * In the root layout. Shows a line at the top of the screen from the press that opens a page until
 * that page is there. It lives here and not in the link, because a menu closes with its links.
 */
export function NavigationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const navigate = useCallback<Navigate>(
    (href, { replace } = {}) => start(() => (replace ? router.replace(href) : router.push(href))),
    [router],
  );
  return (
    <NavigationContext value={navigate}>
      {pending && (
        <div aria-hidden data-navigation-line className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-60 h-0.75 overflow-hidden">
          <div className="h-full animate-navigation bg-accent" />
        </div>
      )}
      {children}
    </NavigationContext>
  );
}

/** Opens a page from code, with the same line as a link. In place of `router.push` and `router.replace`. */
export function useNavigate(): Navigate {
  const navigate = use(NavigationContext);
  if (!navigate) throw new Error("useNavigate needs NavigationProvider");
  return navigate;
}

export interface LinkProps extends Omit<ComponentProps<typeof NextLink>, "href" | "as" | "replace" | "scroll" | "onNavigate"> {
  href: string;
}

/** next/link that answers the press at once: it dims (`aria-busy`) until the page is there. Use it in place of next/link. */
export function Link({ href, ...props }: LinkProps) {
  const navigate = useNavigate();
  const [pending, start] = useTransition();
  return (
    <NextLink
      href={href}
      aria-busy={pending || undefined}
      {...props}
      onNavigate={(e) => {
        e.preventDefault();
        start(() => navigate(href));
      }}
    />
  );
}
