import React from "react";
import KppayLogo from "./KppayLogo";

const BRAND_LOGOS = {
  moov: {
    src: "/images/passerelles/moov.png",
    alt: "Moov Africa",
    fit: "contain",
    background: "#0054A6",
  },
  wave: {
    src: "/images/passerelles/wave.jpg",
    alt: "Wave",
    fit: "cover",
  },
  mtn: {
    src: "/images/passerelles/mtn.webp",
    alt: "MTN",
    fit: "contain",
    background: "#FFCC00",
  },
  orange: {
    src: "/images/passerelles/orange.webp",
    alt: "Orange",
    fit: "cover",
    shape: "square",
  },
  stripe: {
    src: "/images/passerelles/stripe.png",
    alt: "Stripe",
    fit: "cover",
  },
};

function detectBrand(name) {
  const value = String(name || "").toLowerCase();
  if (/k+p+ay|kp\s*pay/.test(value)) return "kppay";
  if (/wave/.test(value)) return "wave";
  if (/orange/.test(value)) return "orange";
  if (/\bmtn\b/.test(value)) return "mtn";
  if (/moov/.test(value)) return "moov";
  if (/stripe/.test(value)) return "stripe";
  return "";
}

function InitialsLogo({ name, className }) {
  const initials = String(name || "?")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <span className={className} aria-hidden>
      <span className="pp-gw-logo__initials">{initials || "?"}</span>
    </span>
  );
}

export default function GatewayBrandLogo({ name, className = "pp-gw-logo" }) {
  const brand = detectBrand(name);
  if (brand === "kppay") return <KppayLogo className={className} />;

  const logo = BRAND_LOGOS[brand];
  if (logo) {
    return (
      <img
        className={[
          className,
          `pp-gw-logo--${logo.fit}`,
          logo.shape === "square" ? "pp-gw-logo--square" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        src={logo.src}
        alt=""
        aria-hidden
        style={{
          ...(logo.background ? { background: logo.background } : {}),
          ...(logo.objectPosition ? { objectPosition: logo.objectPosition } : {}),
        }}
      />
    );
  }

  return <InitialsLogo name={name} className={className} />;
}
