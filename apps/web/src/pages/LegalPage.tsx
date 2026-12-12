import { Link } from "react-router-dom";
import { Badge } from "@tessera/ui";
import { AppShell } from "../components/AppShell";
import { legalDocuments } from "../content/legal";

function slugify(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function LegalPage({
  kind,
}: {
  kind: "terms" | "privacy" | "cookies";
}) {
  const document = legalDocuments[kind];
  return (
    <AppShell>
      <article className="legal container">
        <header className="legal-head">
          <Badge tone="primary">Legal</Badge>
          <h1>{document.title}</h1>
          <p className="legal-summary">{document.summary}</p>
          <div className="legal-meta">
            <span>Effective {document.effective}</span>
            <span aria-hidden="true">·</span>
            <span>Version {document.version}</span>
            <span aria-hidden="true">·</span>
            <span>Applies to tessera.play</span>
          </div>
        </header>

        <div className="legal-body">
          <aside className="legal-toc" aria-label="On this page">
            <span className="legal-toc-title">On this page</span>
            <ol>
              {document.sections.map((section) => (
                <li key={section.heading}>
                  <a href={`#${slugify(section.heading)}`}>
                    {section.heading}
                  </a>
                </li>
              ))}
            </ol>
          </aside>

          <div className="legal-content">
            {document.sections.map((section) => (
              <section key={section.heading} id={slugify(section.heading)}>
                <h2>{section.heading}</h2>
                {section.paragraphs?.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {section.bullets ? (
                  <ul>
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}

            <div className="legal-contact">
              <h2>Need to talk to a person?</h2>
              <p>
                Email <a href="mailto:support.sbei@gmail.com">support.sbei@gmail.com</a>{" "}
                for account, game and privacy help. We answer within 30 days.
              </p>
              <p className="legal-contact-links">
                <Link to="/terms">Terms of Use</Link>
                <Link to="/privacy">Privacy Policy</Link>
                <Link to="/cookies">Cookie &amp; storage policy</Link>
              </p>
            </div>
          </div>
        </div>
      </article>
    </AppShell>
  );
}
