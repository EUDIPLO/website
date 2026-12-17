// Tags of the service provider pages. Kept apart from providers.ts because
// content.config.ts imports them, and that file must not import astro:content.

// What a provider offers to its customers.
export const SERVICES = {
  // Running verification or issuance of credentials for customers.
  verification: "Verification",
  issuance: "Issuance",
  support: "Support",
  integration: "Integration",
  development: "Development",
  hosting: "Hosting",
  training: "Training",
  consulting: "Consulting",
  security: "Security and CRA",
} as const;

// What a provider gives back to the project.
export const CONTRIBUTIONS = {
  code: "Code",
  docs: "Docs",
  dependencies: "Dependencies",
  testing: "Testing",
  security: "Security",
  events: "Events",
  community: "Community",
  other: "Other",
} as const;

export const SERVICE_KEYS = Object.keys(SERVICES) as [keyof typeof SERVICES, ...(keyof typeof SERVICES)[]];
export const CONTRIBUTION_KEYS = Object.keys(CONTRIBUTIONS) as [keyof typeof CONTRIBUTIONS, ...(keyof typeof CONTRIBUTIONS)[]];
