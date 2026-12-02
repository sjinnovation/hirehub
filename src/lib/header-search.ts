import type { Role } from "@/lib/auth";

export type HeaderSearchTarget =
  | { to: "/seeker/jobs"; search: { q?: string } }
  | { to: "/recruiter/jobs"; search: { q?: string } }
  | { to: "/recruiter/crm/contacts"; search: { q?: string } }
  | { to: "/recruiter/applicants"; search: { q?: string } }
  | { to: "/admin/jobs"; search: { q?: string } };

function trimmedSearch(rawQuery: string): { q?: string } {
  const trimmed = rawQuery.trim();
  // exactOptionalPropertyTypes: omit `q` when empty instead of `{ q: undefined }`.
  return trimmed ? { q: trimmed } : {};
}

/** Pathname + role aware destination for the shell header search box. */
export function headerSearchTarget(
  role: Role,
  rawQuery: string,
  pathname = "",
): HeaderSearchTarget {
  const search = trimmedSearch(rawQuery);

  if (role === "recruiter") {
    if (pathname.startsWith("/recruiter/crm")) {
      return { to: "/recruiter/crm/contacts", search };
    }
    if (pathname.startsWith("/recruiter/applicants")) {
      return { to: "/recruiter/applicants", search };
    }
    return { to: "/recruiter/jobs", search };
  }

  if (role === "admin") return { to: "/admin/jobs", search };
  return { to: "/seeker/jobs", search };
}

export function headerSearchPlaceholder(role: Role, pathname = ""): string {
  if (role === "recruiter") {
    if (pathname.startsWith("/recruiter/crm")) return "Search CRM contacts…";
    if (pathname.startsWith("/recruiter/applicants")) return "Search applicants by name…";
    if (pathname.startsWith("/recruiter/company")) return "Search your job posts…";
    return "Search your job posts…";
  }
  if (role === "admin") return "Search jobs by title or company…";
  return "Search jobs by title, company, or location…";
}
