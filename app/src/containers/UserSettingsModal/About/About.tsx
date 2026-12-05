import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import {
  Container,
  Logo,
  ChangeLog,
  Release,
  ReleaseSummary,
  ReleaseTitle,
  ReleaseMeta,
  ReleaseBody
} from "./About.styles";
import { VERSION } from "@utilities/env";

interface ReleaseNotes {
  version: string;
  title?: string;
  date: string;
  html: string;
}

// Matches headings like "v8.4.0 · 🛜 Local First (2026-11-18)", where the name is optional (patch releases).
const RELEASE_HEADING = /<h2[^>]*>v(\S+?)(?: · (.+?))? \((\d{4}-\d{2}-\d{2})\)<\/h2>/;

function parseChangelog(html: string): ReleaseNotes[] {
  return html.split(/(?=<h2)/).flatMap(section => {
    const match = section.match(RELEASE_HEADING);
    if (!match) return [];
    const [heading, version, title, date] = match;
    return [{ version, title: title && decodeHtml(title), date, html: section.replace(heading, "").trim() }];
  });
}

function decodeHtml(html: string) {
  return new DOMParser().parseFromString(html, "text/html").documentElement.textContent;
}

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

function About() {
  const [releases, setReleases] = useState<ReleaseNotes[] | null>(null);

  useEffect(() => {
    import("../../../../../CHANGELOG.md").then(mod => {
      setReleases(parseChangelog(mod.html || ""));
    });
  }, []);

  const hasCurrentRelease = releases?.some(release => release.version === VERSION);

  return (
    <Container>
      <Logo />
      <h1>BetterDo.</h1>
      <h2>Version {VERSION}</h2>
      {releases && (
        <ChangeLog>
          {releases.map((release, index) => (
            <Release
              key={release.version}
              data-patch={!release.title || undefined}
              open={hasCurrentRelease ? release.version === VERSION : index === 0}
            >
              <ReleaseSummary>
                <ChevronRight size={16} aria-hidden />
                <ReleaseTitle>{release.title ?? `v${release.version}`}</ReleaseTitle>
                <ReleaseMeta>
                  {release.title && `v${release.version} · `}
                  <time dateTime={release.date}>{formatDate(release.date)}</time>
                </ReleaseMeta>
              </ReleaseSummary>
              <ReleaseBody dangerouslySetInnerHTML={{ __html: release.html }} />
            </Release>
          ))}
        </ChangeLog>
      )}
    </Container>
  );
}

export default About;
