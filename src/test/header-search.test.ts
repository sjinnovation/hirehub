import { describe, expect, it } from "vitest";
import { headerSearchPlaceholder, headerSearchTarget } from "@/lib/header-search";

describe("headerSearchTarget", () => {
  it("routes seekers to jobs search", () => {
    expect(headerSearchTarget("seeker", "  engineer  ")).toEqual({
      to: "/seeker/jobs",
      search: { q: "engineer" },
    });
  });

  it("routes recruiters to job posts by default", () => {
    expect(headerSearchTarget("recruiter", "frontend")).toEqual({
      to: "/recruiter/jobs",
      search: { q: "frontend" },
    });
  });

  it("routes CRM path to contacts search", () => {
    expect(headerSearchTarget("recruiter", "alex", "/recruiter/crm/contacts")).toEqual({
      to: "/recruiter/crm/contacts",
      search: { q: "alex" },
    });
  });

  it("routes applicants path to applicants search", () => {
    expect(headerSearchTarget("recruiter", "sam", "/recruiter/applicants")).toEqual({
      to: "/recruiter/applicants",
      search: { q: "sam" },
    });
  });

  it("omits empty query for admin", () => {
    expect(headerSearchTarget("admin", "   ")).toEqual({
      to: "/admin/jobs",
      search: {},
    });
  });
});

describe("headerSearchPlaceholder", () => {
  it("varies by recruiter pathname", () => {
    expect(headerSearchPlaceholder("seeker")).toMatch(/title, company/i);
    expect(headerSearchPlaceholder("recruiter")).toMatch(/job posts/i);
    expect(headerSearchPlaceholder("recruiter", "/recruiter/crm")).toMatch(/contacts/i);
    expect(headerSearchPlaceholder("recruiter", "/recruiter/applicants")).toMatch(/applicants/i);
    expect(headerSearchPlaceholder("admin")).toMatch(/title or company/i);
  });
});
