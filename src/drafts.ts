// Drafts (blog posts and service providers with `draft: true`) show up in
// `npm run dev` and in pull request and preview image builds, which set
// SHOW_DRAFTS=true.
// Production never sets it.
export const SHOW_DRAFTS = import.meta.env.DEV || process.env.SHOW_DRAFTS === "true";
