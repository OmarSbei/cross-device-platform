export function SiteCredit({ tv = false }: { tv?: boolean }) {
  return (
    <div className={`site-credit${tv ? " site-credit--tv" : ""}`}>
      <span>© {new Date().getFullYear()} Tessera. All Rights Reserved.</span>
      <span aria-hidden="true">·</span>
      <span>
        Designed And Developed By{" "}
        <a
          href="https://www.instagram.com/sbei_studio_"
          target="_blank"
          rel="noopener noreferrer"
        >
          SBEI Studio
        </a>
      </span>
    </div>
  );
}
