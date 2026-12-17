export const SITE = {
  name: "EUDIPLO",
  url: "https://eudiplo.dev",
  title: "EUDIPLO · Self-hosted middleware for the EU Digital Identity Wallet",
  description:
    "Open-source middleware for the EU Digital Identity Wallet that runs on your own servers. Verify and issue credentials with one API call; personal data stays with you.",
  docs: "https://docs.eudiplo.dev",
  github: "https://github.com/EUDIPLO/eudiplo",
  // This site's repository; guest posts, service provider profiles and their reports arrive as pull requests there.
  websiteRepo: "https://github.com/EUDIPLO/website",
  discord: "https://discord.gg/5Q4bgBQABa",
  // Blog posts; the code of the site is Apache-2.0.
  postLicense: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
};

// Pages of this site. Docs and GitHub sit apart in the header, marked as leaving it.
// A link with a hash also lights up while its section is on screen.
export const NAV = [
  { href: "/self-hosting/", label: "Self-hosting" },
  { href: "/providers/", label: "Service providers" },
  { href: "/blog/", label: "Blog" },
  { href: "/about/", label: "About" },
];

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
export const formatDate = (date: Date) => dateFormat.format(date);
export const isoDate = (date: Date) => date.toISOString().slice(0, 10);

export const KIND = {
  verify: { label: "Verify", className: "" },
  issue: { label: "Issue", className: "issue" },
  test: { label: "Test", className: "test" },
} as const;
