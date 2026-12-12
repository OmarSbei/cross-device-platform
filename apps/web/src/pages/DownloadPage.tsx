import { Link } from "react-router-dom";

export function DownloadPage() {
  return (
    <div className="page">
      <div className="container">
        <div className="download-hero">
          <h1>Get Tessera on your phone</h1>
          <p className="lead">Play anywhere. Your phone becomes the controller.</p>
          <p className="muted">
            No app store needed. Install in seconds from your browser.
          </p>
        </div>

        <div className="download-grid">
          <section className="card download-card">
            <div className="download-card-head">
              <span className="platform-badge android">Android</span>
              <h2>Android</h2>
            </div>
            <p>Download the APK and install it on your device.</p>
            <p className="muted">
              You may need to allow installs from your browser the first time.
            </p>
            <p className="muted">
              The Android app is in preview. Use the web app today for the same
              experience.
            </p>
            <div className="download-actions">
              <a
                className="btn btn-primary"
                href="https://github.com/OmarSbei/cross-device-platform/releases"
                target="_blank"
                rel="noopener noreferrer"
              aria-label="Download the Android APK from GitHub"
              >
                Download APK on GitHub
              </a>
              <Link to="/" className="btn btn-secondary">
                Use the web app
              </Link>
            </div>
            <div className="code-block">
              <span className="muted small">Build it yourself with Expo:</span>
              <code>npx eas-cli build -p android --profile preview</code>
            </div>
          </section>

          <section className="card download-card">
            <div className="download-card-head">
              <span className="platform-badge ios">iPhone and iPad</span>
              <h2>iPhone and iPad</h2>
            </div>
            <p>Install Tessera to your home screen from Safari.</p>
            <ol className="steps">
              <li>Open this site in Safari.</li>
              <li>Tap the Share button at the bottom of the screen.</li>
              <li>Scroll and tap &quot;Add to Home Screen&quot;.</li>
              <li>Tap &quot;Add&quot; to confirm.</li>
            </ol>
            <div className="install-shots">
              <figure>
                <img src="/install/step1.jpg" alt="Safari share button on Tessera" />
                <figcaption>Tap Share</figcaption>
              </figure>
              <figure>
                <img src="/install/step2.jpg" alt="Add to Home Screen option" />
                <figcaption>Choose Add to Home Screen</figcaption>
              </figure>
              <figure>
                <img src="/install/step3.jpg" alt="Confirm add to home screen" />
                <figcaption>Tap Add</figcaption>
              </figure>
            </div>
          </section>
        </div>

        <div className="download-footer">
          <Link to="/" className="btn btn-ghost">
            Back home
          </Link>
          <p className="muted small">
            Need help? Email support.sbei@gmail.com.
          </p>
        </div>
      </div>
    </div>
  );
}
