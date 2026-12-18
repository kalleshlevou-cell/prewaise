import Link from "next/link";

export type AppRoute = "/" | "/creator" | "/reviewer";

interface AppHeaderProps {
  activeHref: AppRoute;
  eyebrow: string;
  title: string;
}

const navItems: Array<{ href: AppRoute; label: string }> = [
  { href: "/", label: "Overview" },
  { href: "/creator", label: "Creator" },
  { href: "/reviewer", label: "Reviewer" },
];

export function AppHeader({ activeHref, eyebrow, title }: AppHeaderProps) {
  return (
    <header className="site-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
      </div>
      <nav className="role-nav" aria-label="Workspace">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={activeHref === item.href ? "active" : ""}
            aria-current={activeHref === item.href ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
