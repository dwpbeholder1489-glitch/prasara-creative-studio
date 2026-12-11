import Link from "next/link";

export function Brand({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return <Link href={href} aria-label="PRASARA Creative Studio" className="brand">
    <span className="brand-mark" aria-hidden="true" />
    {!compact && <span><strong>PRASARA</strong><small>Creative Studio</small></span>}
  </Link>;
}
