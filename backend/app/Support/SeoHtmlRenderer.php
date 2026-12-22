<?php

namespace App\Support;

class SeoHtmlRenderer
{
    public static function render(string $html, string $locale): string
    {
        if ($locale !== 'en') {
            return $html;
        }

        $html = str_replace('<html lang="de">', '<html lang="en">', $html);

        $englishHead = <<<'HTML'
<!-- SEO_HEAD_START -->
    <title>CacheBuilder – Interactive GPS Adventures for Geocaches in the Browser</title>
    <meta
      name="description"
      content="Create interactive GPS adventures for geocaches with no coding required — zones, minigames, smartphone sensors &amp; QR codes. Play directly in the browser with no app store."
    />
    <meta
      name="keywords"
      content="geocaching, GPS adventure, interactive geocaches, CacheBuilder, QR code cache, night cache, multi-cache, create GPS game, web app"
    />
    <meta name="author" content="CacheBuilder" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="https://cachebuilder.de/en" />
    <link rel="alternate" hreflang="de" href="https://cachebuilder.de/" />
    <link rel="alternate" hreflang="en" href="https://cachebuilder.de/en" />
    <link rel="alternate" hreflang="x-default" href="https://cachebuilder.de/" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="apple-touch-icon" href="/og-image-en.png" />

    <!-- Open Graph (Facebook, WhatsApp, LinkedIn, Discord) -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="CacheBuilder" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:locale:alternate" content="de_DE" />
    <meta property="og:url" content="https://cachebuilder.de/en" />
    <meta
      property="og:title"
      content="CacheBuilder – Interactive GPS Adventures for Geocaches"
    />
    <meta
      property="og:description"
      content="Create interactive geocaching games with GPS zones, minigames, compass, QR codes, and branching dialogs — no coding required, playable right in the browser."
    />
    <meta property="og:image" content="https://cachebuilder.de/og-image-en.png" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta
      property="og:image:alt"
      content="CacheBuilder – Interactive GPS Adventures for Geocaches on cachebuilder.de"
    />

    <!-- Twitter / X Cards -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta
      name="twitter:title"
      content="CacheBuilder – Interactive GPS Adventures for Geocaches"
    />
    <meta
      name="twitter:description"
      content="Interactive geocaching adventures with GPS zones, minigames, sensors &amp; QR codes — play directly in the browser with no app store or player login."
    />
    <meta name="twitter:image" content="https://cachebuilder.de/og-image-en.png" />
    <meta
      name="twitter:image:alt"
      content="CacheBuilder – Interactive GPS Adventures for Geocaches"
    />

    <!-- Structured Data (JSON-LD) -->
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "WebApplication",
            "name": "CacheBuilder",
            "url": "https://cachebuilder.de/en",
            "description": "Create interactive GPS adventures for geocaches with no coding required — zones, minigames, smartphone sensors, branching dialogs, and QR codes. Play directly in the browser with no app store.",
            "applicationCategory": "GameApplication",
            "operatingSystem": "Web, Android, iOS",
            "inLanguage": ["en", "de"],
            "isAccessibleForFree": true,
            "offers": {
              "@type": "Offer",
              "price": "0",
              "priceCurrency": "EUR"
            },
            "image": "https://cachebuilder.de/og-image-en.png",
            "featureList": [
              "GPS zones (circles & polygons) with map switcher (OSM, OpenTopoMap & Satellite), radar and vibration",
              "9 interactive minigames: combination lock, hot-cold detector, UV light, image hotspots, Morse puzzles, compass, shake, virtual radio tuner & rotatable cipher wheel",
              "Read-aloud mode (text-to-speech), ambient audio & QR code scanner with printable sheets",
              "Visual When-If-Then rule editor, flowchart, templates & Play-Anywhere",
              "Secret beta-tester link & auto-generated Reviewer Documentation (plain text & PDF)",
              "Offline mode (PWA), dark mode with dimmed map & save-state transfer (QR code / .cbb file)"
            ]
          },
          {
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "Do geocachers need an app or an account to play?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "No. Players simply open the game link from the listing or scan the starting QR code right in their smartphone browser — no app store and no sign-up required."
                }
              },
              {
                "@type": "Question",
                "name": "Do I need to know how to code to build an adventure?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "No. With the visual When-If-Then editor, ready-made templates, and the built-in flowchart, you simply click together zones, puzzles, dialogs, and rules."
                }
              },
              {
                "@type": "Question",
                "name": "Which interactive features and sensors does CacheBuilder support?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "GPS zones with map switcher (OSM, Topo & Satellite), radar and vibration, QR codes, 9 minigames (combination lock, hot-cold detector, UV light, image hotspots, Morse puzzles, compass, shake, virtual radio tuner & rotatable cipher wheel), read-aloud mode, notebook, branching dialogs, timers, Play-Anywhere, dark mode, offline mode (PWA), and save-state transfer via QR code and .cbb file."
                }
              },
              {
                "@type": "Question",
                "name": "Can I test my game before publishing it?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Yes. Test GPS, QR scans, time windows, languages, and all minigames comfortably on desktop — or share your unpublished draft via a secret beta-tester link for field testing. For regular players, GPS simulation is hidden by default, and CacheBuilder auto-generates complete Reviewer Documentation (plain text & PDF)."
                }
              },
              {
                "@type": "Question",
                "name": "Does CacheBuilder work in the woods without cell signal?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Yes. In the player, tap “Save for offline” once while connected: story, images, audio, and OpenStreetMap tiles are cached locally. GPS, compass, QR scanner, and minigames then run completely offline; completion codes auto-sync when you are back online."
                }
              },
              {
                "@type": "Question",
                "name": "Can I pause a game or transfer my progress to another phone?",
                "acceptedAnswer": {
                  "@type": "Answer",
                  "text": "Yes. Your progress is saved automatically in the browser and resumes seamlessly when you return. You can also transfer your progress directly to another smartphone via QR code or download a .cbb backup file to restore later."
                }
              }
            ]
          }
        ]
      }
    </script>
    <!-- SEO_HEAD_END -->
HTML;

        $englishNoscript = <<<'HTML'
<!-- NOSCRIPT_START -->
    <noscript>
      <main style="max-width:720px;margin:0 auto;padding:2rem;font-family:system-ui,sans-serif;line-height:1.6;">
        <h1>CacheBuilder – Interactive GPS Adventures for Geocaches</h1>
        <p>
          With CacheBuilder you design interactive geocaching games with no coding required —
          featuring GPS zones, items, characters, branching dialogs, timers, minigames,
          smartphone sensors, and QR codes. Players start right in their smartphone browser
          with no app store and no login.
        </p>
        <p>Please enable JavaScript to use the editor or player.</p>
        <p>
          <a href="/legal-notice">Legal Notice</a> |
          <a href="/privacy">Privacy Policy</a>
        </p>
      </main>
    </noscript>
    <!-- NOSCRIPT_END -->
HTML;

        $html = preg_replace(
            '/<!-- SEO_HEAD_START -->.*?<!-- SEO_HEAD_END -->/s',
            $englishHead,
            $html,
            1
        ) ?? $html;

        $html = preg_replace(
            '/<!-- NOSCRIPT_START -->.*?<!-- NOSCRIPT_END -->/s',
            $englishNoscript,
            $html,
            1
        ) ?? $html;

        return $html;
    }
}
