import { defineCollection, reference } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { CONTRIBUTION_KEYS, SERVICE_KEYS } from "./provider-tags";

const blog = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/blog" }),
  schema: z.object({
    title: z.string(),
    description: z.string().max(200),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    author: z.string().default("The EUDIPLO maintainers"),
    // For guest authors (see CONTRIBUTING.md): a page about them, and the
    // organization they work for, shown next to their name.
    authorUrl: z.url().optional(),
    affiliation: z.string().optional(),
    tags: z.array(z.string().regex(/^[a-z0-9-]+$/)).default([]),
    // Optional illustration: a file in src/assets/blog/. Shown on the post's
    // card and at the top of the post, and used as its link preview image.
    image: z
      .object({
        src: z.string().regex(/^[\w.-]+\.(png|jpe?g|webp)$/),
        alt: z.string().min(1),
      })
      .optional(),
    // Drafts build in `astro dev` only.
    draft: z.boolean().default(false),
  }),
});

const useCases = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/use-cases" }),
  schema: z.object({
    title: z.string(),
    // Headline of the detail page.
    headline: z.string(),
    description: z.string().max(200),
    order: z.number(),
    kind: z.enum(["verify", "issue", "test"]),
    who: z.string(),
    // Card text on the overview and the home page.
    summary: z.string(),
    facts: z.array(
      z.object({
        label: z.string(),
        text: z.string().optional(),
        chips: z.array(z.string()).optional(),
        href: z.url().optional(),
        linkText: z.string().optional(),
      }),
    ),
    cta: z.object({ text: z.string(), href: z.url() }),
  }),
});

// Service providers: companies that offer services around EUDIPLO and contribute
// back. One file per provider; the body is the profile on the provider's page.
const providers = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/providers" }),
  schema: z.object({
    name: z.string(),
    // Card text on the overview, at most two or three sentences.
    summary: z.string().max(240),
    website: z.url(),
    // The provider's own page about its EUDIPLO services, if there is one.
    offer: z.url().optional(),
    contact: z.string().optional(),
    // Files in public/providers/. `logoDark` is used in the dark theme; without
    // it, the logo sits on a light plate there.
    logo: z.string().regex(/^[\w.-]+\.(svg|png|webp)$/).optional(),
    logoDark: z.string().regex(/^[\w.-]+\.(svg|png|webp)$/).optional(),
    services: z.array(z.enum(SERVICE_KEYS)).min(1),
    languages: z.array(z.string().regex(/^[a-z]{2}$/)).min(1),
    location: z.string(),
    // The day the provider was listed. The first report is due for the
    // half-year that this date falls in.
    since: z.coerce.date(),
    // Set when a provider stops. It moves to "Former service providers";
    // its page and reports stay online.
    until: z.coerce.date().optional(),
    // Drafts build in `astro dev` only.
    draft: z.boolean().default(false),
  }),
});

const contribution = z.object({
  type: z.enum(CONTRIBUTION_KEYS),
  text: z.string(),
  href: z.url().optional(),
});

// Half-year reports, in src/content/provider-reports/<provider>/<year>-h<1|2>.md.
// Reports are never removed, also when a provider stops.
const providerReports = defineCollection({
  loader: glob({ pattern: "*/*.md", base: "./src/content/provider-reports" }),
  schema: z.object({
    provider: reference("providers"),
    period: z.string().regex(/^\d{4}-H[12]$/),
    published: z.coerce.date(),
    contributed: z.array(contribution).default([]),
    // What the provider plans for the following half-year.
    planned: z.array(contribution).default([]),
  }),
});

export const collections = { blog, "use-cases": useCases, providers, "provider-reports": providerReports };
