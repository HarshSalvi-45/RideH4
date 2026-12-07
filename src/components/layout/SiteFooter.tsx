import Link from "next/link";
import { DEMO_NOTICE, FOOTER_LINKS, TAGLINE } from "@/lib/constants";
import { Container } from "./Container";
import { Logo } from "./Logo";

/** Navy footer with links and the demo notice (design system 9.4). */
export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-auto bg-navy-900 text-gray-300">
      <Container className="grid gap-8 py-12 sm:grid-cols-3">
        <div className="grid content-start gap-3">
          <Logo onDark />
          <p className="text-[15px]">{TAGLINE}</p>
        </div>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-[15px]">
            {FOOTER_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-[15px]">{DEMO_NOTICE}</p>
      </Container>
      <div className="border-t border-navy-800">
        <Container className="py-4 text-[13px]">© {year} RideH4 · College project</Container>
      </div>
    </footer>
  );
}
