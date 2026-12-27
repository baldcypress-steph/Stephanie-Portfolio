import siteJson from "@/content/site.json";
import caseStudiesJson from "@/content/case-studies.json";
import agoCaseStudyJson from "@/content/ago-case-study.json";

/** Cover key -> image path. AGO image paths can also be supplied directly. */
const DEFAULT_COVER =
  "https://placehold.co/800x600/eeeeee/999999?text=Case+Study+1";

const covers: Record<string, string> = {
  "case-1": "/KwavooLogo.png",
  "case-2": "/AGO.png",
  "case-3": "/diarystudy-apps.png",
  "process-research": "https://placehold.co/800x600/eeeeee/999999?text=Process+Research",
  "process-wireframes": "https://placehold.co/800x600/eeeeee/999999?text=Process+Wireframes",
  "process-explorations": "https://placehold.co/800x600/eeeeee/999999?text=Process+Explorations",
  "process-testing": "https://placehold.co/800x600/eeeeee/999999?text=Process+Testing",
  "process-system": "https://placehold.co/800x600/eeeeee/999999?text=Process+System",
  "process-final": "https://placehold.co/800x600/eeeeee/999999?text=Process+Final",
};

export const portrait = "/portrait-1204.jpg";
export const spherePuzzle = "/sphere/sphere-puzzle.webp";
export const landscape1 = "/landscape1.JPG";
export const landscape2 = "/landscape2.JPG";
export const landscape3 = "/landscape3.JPG";
export const landscape4 = "/landscape4.JPG";
/** The doll-head avatar on the About page: resting face, eyes closed, smile (same size and framing). */
export const avatarImages = {
  base: "/doll/base.webp",
  blink: "/doll/blink.webp",
  smile: "/doll/smile.webp",
};

export type Social = { label: string; href: string };
export type Experience = { role: string; company: string; period: string; summary: string };
export type SkillGroup = { group: string; items: string[] };

export type Site = {
  name: string;
  role: string;
  tagline: string;
  availability: string;
  email: string;
  location: string;
  socials: Social[];
  about: {
    portraitAlt: string;
    avatar: { alt: string; greeting: string; hoverGreeting: string };
    paragraphs: string[];
    puzzle: { heading: string; paragraphs: string[]; button: string; imageAlt: string; pageIntro: string };
    experience: Experience[];
    skills: SkillGroup[];
    currently: string[];
  };
};

export type ProcessBlock = {
  heading: string;
  body: string;
  bullets?: string[];
  image: string | null;
  imageAlt?: string;
  images?: { key: string; alt?: string }[];
};

export type Result = { metric: string; label: string };
export type Finding = { title: string; body: string };
export type Decision = { title: string; body: string };

export type CaseStudy = {
  slug: string;
  title: string;
  subtitle: string;
  year: string;
  role: string;
  timeline: string;
  team: string;
  tools: string[];
  featured: boolean;
  comingSoon?: boolean;
  cover: string;
  overview: string;
  context?: string;
  problem: string;
  problemPoints?: string[];
  goals?: string[];
  research?: { summary: string; findings: Finding[] };
  process: ProcessBlock[];
  decisions?: Decision[];
  results: Result[];
  outcome: string;
  testimonial?: { quote: string; author: string };
  learnings?: string[];
  reflection: string;
};

export const site = siteJson as Site;
// Cards appear in the order of case-studies.json. AGO's full content lives in its own file,
// so it takes the place of its entry there.
export const caseStudies = caseStudiesJson.map((study) =>
  study.slug === "Art Gallery of Ontario" ? agoCaseStudyJson : study,
) as CaseStudy[];

export const featuredCaseStudies = caseStudies.filter((c) => c.featured);

export function getCaseStudy(slug: string): CaseStudy | undefined {
  return caseStudies.find((c) => c.slug === slug);
}

export function getCoverImage(key: string): string {
  if (key.startsWith("ago/")) return `/${key}`;
  return covers[key] ?? DEFAULT_COVER;
}

export function getNextCaseStudy(slug: string): CaseStudy | undefined {
  const i = caseStudies.findIndex((c) => c.slug === slug);
  if (i === -1) return undefined;
  return caseStudies[(i + 1) % caseStudies.length];
}
