import { ImageResponse } from "next/og";
import { isLocale, localeCodes, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { site } from "@/lib/content";

const size = { width: 1200, height: 630 };

const HEX = "polygon(50% 0%, 93.3% 25%, 93.3% 75%, 50% 100%, 6.7% 75%, 6.7% 25%)";
const PAPER = "#0b0d10";
const ACCENT = "#6cbcd6";

/* A file of its own, at /<locale>/og.png, rather than the opengraph-image
   convention: the site is a static export, and a static host types what it
   serves by extension. Crawlers that are strict about Content-Type (Facebook's
   is) reject an image served without one. */
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return localeCodes.map((locale) => ({ locale }));
}

/* The same constellation the site draws on a canvas behind every section,
   here as a fixed figure: the card is a still image, so the network is
   placed by hand rather than simulated. Coordinates are in card pixels. */
const NODES: [number, number][] = [
  [858, 96],
  [1012, 48],
  [1148, 138],
  [944, 206],
  [1086, 268],
  [826, 300],
  [982, 372],
  [1136, 430],
  [900, 470],
  [1044, 552],
  [1176, 586],
];
const EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [0, 3],
  [1, 3],
  [2, 4],
  [3, 4],
  [0, 5],
  [3, 6],
  [4, 6],
  [4, 7],
  [5, 6],
  [6, 8],
  [6, 9],
  [7, 9],
  [8, 9],
  [9, 10],
  [7, 10],
];

/**
 * The share card: the first and often the only thing a prospect sees, because
 * a link pasted into WhatsApp is how this business travels.
 *
 * It is generated rather than drawn, so it carries the headline in the
 * language of the page that was shared.
 *
 * What it used to be: the wordmark, the headline, a hairline, and a row with
 * the four practices on the left and the city on the right, set to
 * space-between with nothing to stop them. In Spanish the practice list is
 * sixty-nine characters and the two collided, so the card went out with the
 * city printed through the middle of the last practice.
 *
 * What it is now: the brand mark bleeding off the right edge, the accent
 * carried down the left edge and across the rule, the headline given the room
 * to be read across a phone's chat window, and the practices set as chips that
 * wrap instead of colliding. No city anywhere on it.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "en";
  const dict = getDictionary(locale);

  const headline = dict.hero.headline;
  // Chinese says in ten characters what Spanish needs forty-five for, so the
  // headline is sized by what it actually is, not by one number for all six.
  const headlineSize =
    headline.length <= 16 ? 88 : headline.length <= 40 ? 72 : headline.length <= 50 ? 64 : 57;

  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          background: PAPER,
          color: "#f1f3f5",
          fontFamily: "sans-serif",
        }}
      >
        {/* Light from the top left, the way it falls on the site itself. */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            display: "flex",
            backgroundImage:
              "radial-gradient(780px 540px at 6% -10%, rgba(108,188,214,0.30), rgba(11,13,16,0) 62%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            display: "flex",
            backgroundImage:
              "radial-gradient(640px 480px at 104% 112%, rgba(108,188,214,0.18), rgba(11,13,16,0) 58%)",
          }}
        />

        {/* The mark, enormous and half off the edge: a shape, not a logo. */}
        <div
          style={{
            position: "absolute",
            top: 22,
            left: 836,
            width: 540,
            height: 590,
            display: "flex",
            background: "rgba(108,188,214,0.08)",
            clipPath: HEX,
          }}
        />

        {EDGES.map(([a, b]) => {
          const [x1, y1] = NODES[a];
          const [x2, y2] = NODES[b];
          const dx = x2 - x1;
          const dy = y2 - y1;
          return (
            <div
              key={`${a}-${b}`}
              /* Laid out from its midpoint, because the renderer turns a
                 box about its own centre and does not take an origin. */
              style={{
                position: "absolute",
                left: Math.round(x1 + dx / 2 - Math.hypot(dx, dy) / 2),
                top: Math.round(y1 + dy / 2),
                width: Math.round(Math.hypot(dx, dy)),
                height: 1,
                display: "flex",
                background: "rgba(108,188,214,0.26)",
                transform: `rotate(${(Math.atan2(dy, dx) * 180) / Math.PI}deg)`,
              }}
            />
          );
        })}
        {NODES.map(([x, y], i) => (
          <div
            key={`n${i}`}
            style={{
              position: "absolute",
              left: x - 3,
              top: y - 3,
              width: 6,
              height: 6,
              borderRadius: 6,
              display: "flex",
              background: i % 3 === 0 ? "rgba(108,188,214,0.85)" : "rgba(108,188,214,0.45)",
            }}
          />
        ))}

        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            height: "100%",
            width: "100%",
            padding: "62px 80px 58px 92px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 15 }}>
              <div style={{ width: 21, height: 24, display: "flex", background: ACCENT, clipPath: HEX }} />
              <div style={{ fontSize: 25, letterSpacing: 5, fontWeight: 700 }}>PRIMENEX IT</div>
            </div>
            <div style={{ fontSize: 21, letterSpacing: 1, color: "#8e9aa4" }}>{site.domain}</div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flexGrow: 1,
              justifyContent: "center",
              paddingTop: 18,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div style={{ width: 36, height: 2, display: "flex", background: ACCENT }} />
              <div
                style={{
                  fontSize: 19,
                  letterSpacing: 5,
                  fontWeight: 600,
                  color: ACCENT,
                  textTransform: "uppercase",
                }}
              >
                {dict.hero.kicker}
              </div>
            </div>

            <div
              style={{
                marginTop: 24,
                fontSize: headlineSize,
                lineHeight: 1.04,
                letterSpacing: -2.4,
                fontWeight: 600,
                maxWidth: 850,
              }}
            >
              {headline}
            </div>

            <div
              style={{
                marginTop: 24,
                fontSize: 25,
                lineHeight: 1.35,
                color: "#aeb8c0",
                maxWidth: 740,
              }}
            >
              {dict.meta.tagline}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                height: 1,
                width: "100%",
                display: "flex",
                backgroundImage:
                  "linear-gradient(90deg, rgba(108,188,214,0.9), rgba(108,188,214,0.10) 58%, rgba(108,188,214,0))",
              }}
            />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 11, marginTop: 24 }}>
              {dict.practiceIndex.map((practice) => (
                <div
                  key={practice}
                  style={{
                    display: "flex",
                    padding: "9px 20px",
                    borderRadius: 999,
                    border: "1px solid rgba(255,255,255,0.15)",
                    background: "rgba(255,255,255,0.035)",
                    fontSize: 19,
                    color: "#c6d0d8",
                  }}
                >
                  {practice}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
