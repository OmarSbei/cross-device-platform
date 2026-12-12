import { Link } from "react-router-dom";

export function DownloadPage() {
  return (
    <div className="page">
      <div className="container">
        <h1>Get Tessera on your phone</h1>
        <p className="lead">Play anywhere. Your phone becomes the controller.</p>

        <div className="download-grid">
          <section className="card">
            <h2>Android</h2>
            <p>Download the APK and install it on your device.</p>
            <p className="muted">
              You may need to allow installs from your browser the first time.
            </p>
            <p className="muted">
              The Android app is in preview. Install Tessera to your home screen
              from the browser for the same experience today.
            </p>
            <a className="btn btn-primary" href="/" >
              Use the web app
            </a>
          </section>

          <section className="card">
            <h2>iPhone and iPad</h2>
            <p>Install Tessera to your home screen from Safari.</p>
            <ol className="steps">
              <li>Open this site in Safari.</li>
              <li>Tap the Share button at the bottom of the screen.</li>
              <li>Scroll and tap "Add to Home Screen".</li>
              <li>Tap "Add" to confirm.</li>
            </ol>
            <div className="install-shots">
              <figure>
                <img src="/install/step1.jpg" alt="Safari share button" />
                <figcaption>Tap Share</figcaption>
              </figure>
              <figure>
                <img src="/install/step2.jpg" alt="Add to Home Screen" />
                <figcaption>Choose Add to Home Screen</figcaption>
              </figure>
              <figure>
                <img src="/install/step3.jpg" alt="Confirm add" />
                <figcaption>Tap Add</figcaption>
              </figure>
            </div>
          </section>
        </div>

        <p>
          <Link to="/" className="btn btn-ghost">Back home</Link>
        </p>
      </div>
    </div>
  );
}
