"use client";

import type { ComponentType } from "react";

import type { RestaurantSettings } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import type { LocalizedLabel } from "@/lib/labels";

type IconProps = { className?: string };

export function FacebookGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M13.5 21v-7.4h2.5l.4-2.9h-2.9V8.85c0-.84.23-1.41 1.44-1.41h1.54V4.85c-.27-.04-1.18-.11-2.24-.11-2.22 0-3.74 1.35-3.74 3.84v2.13H8v2.9h2.44V21h3.06Z" />
    </svg>
  );
}

export function InstagramGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function TikTokGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M16.6 3.5c.32 2.13 1.55 3.55 3.65 3.7v2.72c-1.28.06-2.5-.33-3.68-1.08v5.66c0 3.72-2.4 6.05-5.76 6-2.66-.04-4.85-1.8-5.34-4.3-.67-3.42 1.88-6.38 5.38-6.34.32 0 .64.03.95.09v2.82a3.1 3.1 0 0 0-1.03-.17 2.47 2.47 0 0 0-2.54 2.58 2.38 2.38 0 0 0 2.2 2.28c1.36.08 2.44-.86 2.44-2.44V3.5h3.73Z" />
    </svg>
  );
}

export function YouTubeGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8C22 15.2 22 12 22 12s0-3.2-.4-4.8ZM10 15.2V8.8L15.5 12 10 15.2Z"
      />
    </svg>
  );
}

export function XGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
    </svg>
  );
}

export interface SocialItem {
  id: string;
  label: LocalizedLabel;
  href: string;
  icon: ComponentType<IconProps>;
}

export function isHttpUrl(value: string | undefined | null): value is string {
  return Boolean(value && /^https?:\/\//i.test(value.trim()));
}

export const DEFAULT_SOCIAL_URLS: Record<string, string> = {
  facebook: "https://www.facebook.com",
  instagram: "https://www.instagram.com",
  youtube: "https://www.youtube.com",
  tiktok: "https://www.tiktok.com",
  x: "https://x.com",
};

export const SOCIAL_LINK_CLASS =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-container text-primary transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-110 hover:bg-primary hover:text-on-primary hover:shadow-[0_8px_20px_-8px_rgba(140,94,36,0.65)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface-container-lowest active:translate-y-0 active:scale-95";

function activeSocialUrl(
  settings: RestaurantSettings,
  platforms: string[],
): string | undefined {
  const links = settings.socialLinks ?? [];
  const match = links.find(
    (link) =>
      link &&
      link.isActive !== false &&
      isHttpUrl(link.url) &&
      platforms.includes(String(link.platform || "").toLowerCase()),
  );
  return match?.url.trim();
}

function configuredUrl(value: string | undefined, fallback: string): string {
  return isHttpUrl(value) ? value.trim() : fallback;
}

/**
 * Single source of truth for customer-facing social links.
 * Used by the drawer navigation and the menu footer so platforms, fallback
 * URLs, labels, sizing and brass hover states stay identical everywhere.
 */
export function getSocialLinks(
  settings: RestaurantSettings,
  defaults: Record<string, string> = DEFAULT_SOCIAL_URLS,
): SocialItem[] {
  const items: SocialItem[] = [
    {
      id: "facebook",
      label: ["Facebook", "Facebook", "Facebook"],
      href: configuredUrl(
        activeSocialUrl(settings, ["facebook"]) || settings.facebookUrl,
        defaults.facebook,
      ),
      icon: FacebookGlyph,
    },
    {
      id: "instagram",
      label: ["Instagram", "Instagram", "Instagram"],
      href: configuredUrl(
        activeSocialUrl(settings, ["instagram"]) || settings.instagramUrl,
        defaults.instagram,
      ),
      icon: InstagramGlyph,
    },
    {
      id: "youtube",
      label: ["YouTube", "YouTube", "YouTube"],
      href: configuredUrl(
        activeSocialUrl(settings, ["youtube"]) || settings.youtubeUrl,
        defaults.youtube,
      ),
      icon: YouTubeGlyph,
    },
    {
      id: "tiktok",
      label: ["TikTok", "TikTok", "TikTok"],
      href: configuredUrl(
        activeSocialUrl(settings, ["tiktok"]) || settings.tiktokUrl,
        defaults.tiktok,
      ),
      icon: TikTokGlyph,
    },
    {
      id: "x",
      label: ["X", "X", "X"],
      href: configuredUrl(
        activeSocialUrl(settings, ["x", "twitter"]) || settings.xUrl,
        defaults.x,
      ),
      icon: XGlyph,
    },
  ];
  return items.filter((item) => isHttpUrl(item.href));
}

interface SocialLinksProps {
  settings: RestaurantSettings;
  /** Optional pre-resolved list (e.g. drawer shares its computed list). */
  links?: SocialItem[];
  onNavigate?: () => void;
  className?: string;
}

export function SocialLinks({
  settings,
  links,
  onNavigate,
  className = "flex items-center justify-center gap-1 min-[360px]:gap-2 sm:gap-3",
}: SocialLinksProps) {
  const { t } = useLanguage();
  const socials = links ?? getSocialLinks(settings);
  if (socials.length === 0) return null;

  return (
    <div
      role="group"
      aria-label={t("Social media", "ማህበራዊ ሚዲያ", "Miidiyaa Hawaasaa")}
      className={className}
    >
      {socials.map((social) => {
        const Icon = social.icon;
        return (
          <a
            key={social.id}
            href={social.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onNavigate}
            aria-label={t(...social.label)}
            className={SOCIAL_LINK_CLASS}
          >
            <Icon className="h-5 w-5" />
          </a>
        );
      })}
    </div>
  );
}

export default SocialLinks;
