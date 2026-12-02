/**
 * Shared horizontal layout for app header + main content so search and
 * profile controls align with dashboard welcome cards across roles.
 */
export const APP_CONTENT_SHELL =
  "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10" as const;

/** Full-height AI chat layout inside the app shell (seeker assistant + recruiter agent). */
export const AI_CHAT_SHELL =
  "flex h-[calc(100dvh-4rem)] flex-col overflow-hidden bg-muted/40 sm:-mx-2 lg:flex-row lg:-mx-4" as const;

export const AI_CHAT_PANEL = "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background" as const;

export const AI_CHAT_COMPOSER_BAR =
  "shrink-0 border-t border-border/80 bg-background px-4 py-3 sm:px-6" as const;
