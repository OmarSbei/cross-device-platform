export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface LegalDocument {
  slug: "terms" | "privacy" | "cookies";
  title: string;
  summary: string;
  effective: string;
  version: string;
  sections: LegalSection[];
}

const EFFECTIVE = "12 December 2026";
const OPERATOR = "Tessera Labs";
const CONTACT = "support.sbei@gmail.com";
const PRIVACY = "support.sbei@gmail.com";

export const terms: LegalDocument = {
  slug: "terms",
  title: "Terms of Use",
  summary:
    "The rules for playing Tessera, whether you join as a guest or create an account.",
  effective: EFFECTIVE,
  version: "1.1",
  sections: [
    {
      heading: "1. These terms",
      paragraphs: [
        `These Terms of Use are an agreement between you and ${OPERATOR} ("Tessera", "we", "us") for the Tessera games service, including the website, the mobile apps, the TV display and the realtime game servers (together, the "Service").`,
        "By joining a room, hosting a game or creating an account, you agree to these terms. If you do not agree, do not use the Service.",
      ],
    },
    {
      heading: "2. Who we are",
      paragraphs: [
        `${OPERATOR} operates Tessera. You can reach us at ${CONTACT}.`,
        "Tessera is a party game platform. Rooms are hosted on our servers but organised by players. The host of a room chooses the game and settings and can start rounds.",
      ],
    },
    {
      heading: "3. Who can use Tessera",
      bullets: [
        "You must be at least 13 years old. If the law where you live sets a higher age for digital services, that age applies.",
        "If you are under 18, you confirm that a parent or guardian allows you to use the Service.",
        "You must be able to enter into a binding agreement in your country.",
        "We may offer the Service in a limited set of countries and may block access where required by law.",
      ],
    },
    {
      heading: "4. Guest play",
      paragraphs: [
        "You can join a room without an account. As a guest we store a random session token and the display name you type on your device so you can reconnect after a refresh. Guest sessions and room state are temporary.",
        "Guest play is covered by these terms. Sections about acceptable use, game fairness and liability apply to everyone.",
      ],
    },
    {
      heading: "5. Accounts and security",
      bullets: [
        "Provide a valid email address and an accurate display name. Do not impersonate another person or brand.",
        "Keep your password private. You are responsible for activity under your account.",
        "One account per person. Do not create accounts to evade a suspension or to manipulate scores.",
        "Tell us promptly at " + CONTACT + " if you believe your account has been compromised.",
        "You can reset a forgotten password from the sign-in page. The link arrives by email, works once and expires after one hour. A reset signs out every device.",
        "You can change your password or sign out every device from your account page. We may lock sign-in for 15 minutes after repeated failed attempts.",
      ],
    },
    {
      heading: "6. Acceptable use",
      paragraphs: ["Do not use the Service to:"],
      bullets: [
        "harass, threaten, bully or discriminate against anyone;",
        "post display names or content that is unlawful, hateful, sexually explicit or invasive of privacy;",
        "cheat, automate answers, run bots, scrape rooms or attack the servers;",
        "reverse engineer or copy the Service except where the law expressly permits it;",
        "collect other players' personal data without their consent;",
        "impersonate Tessera staff or another player;",
        "use the Service for commercial gambling or anything that breaks applicable law.",
      ],
    },
    {
      heading: "7. Your content",
      paragraphs: [
        "You keep ownership of the display name and any content you submit. You grant us a non-exclusive, worldwide licence to host, display and transmit that content for the purpose of running the Service.",
        "We may remove content or a display name that breaks these terms or that we reasonably believe is harmful. Report problems to " +
          CONTACT +
          ".",
      ],
    },
    {
      heading: "8. Game rules and scores",
      paragraphs: [
        "Each game has its own rules shown in the room. The server is the source of truth for questions, timing, answers and scores. A score shown on a device is a copy of the server state.",
        "Scores have no cash value and cannot be exchanged for money or prizes unless we announce a specific promotion with its own rules.",
        "We may correct or remove scores that result from a bug, automation or abuse. Where possible, we will explain the change in the room or by email.",
      ],
    },
    {
      heading: "9a. Changes to these terms",
      paragraphs: [
        "We record each version that we publish. The current version is shown at the top of this page.",
      ],
      bullets: [
        "1.0 — 12 December 2026: first public version.",
        "1.1 — 12 December 2026: added email verification, password reset, change password, sign out everywhere, the minimum age promise, data retention and the current list of providers.",
      ],
    },
    {
      heading: "9. Availability and changes",
      paragraphs: [
        "Tessera is provided as-is while we build it. Rooms can expire after two hours of inactivity, servers can restart, and features can change or be withdrawn.",
        "We may update these terms. If a change is material, we will give reasonable notice in the app or by email before it takes effect. Continuing to use the Service after the effective date means you accept the updated terms.",
      ],
    },
    {
      heading: "10. Suspension and termination",
      paragraphs: [
        "You can stop using the Service at any time and delete your account from your account page. Deletion removes your profile, sessions and saved scores. Room state for a game in progress may disappear immediately.",
        "We may suspend or terminate access if you seriously or repeatedly break these terms, if required by law, or to protect other players and the Service. Where reasonable, we will tell you why and how to appeal at " +
          PRIVACY +
          ".",
      ],
    },
    {
      heading: "11. Third-party services",
      paragraphs: [
        "The web app loads the Inter typeface from Google Fonts. Links to other sites are provided for convenience and are governed by those sites' own terms. We are not responsible for third-party services.",
      ],
    },
    {
      heading: "12. Disclaimers",
      paragraphs: [
        'To the fullest extent permitted by law, the Service is provided "as is" and "as available" without warranties of any kind, whether express or implied, including fitness for a particular purpose, availability, accuracy of game content or uninterrupted access.',
        "Nothing in these terms limits rights you have under mandatory consumer law in your country.",
      ],
    },
    {
      heading: "13. Limitation of liability",
      paragraphs: [
        "To the fullest extent permitted by law, we are not liable for indirect, incidental or consequential losses, loss of data, loss of goodwill or lost profits arising from your use of the Service.",
        "Our total liability for any claim relating to the Service is limited to the greater of (a) the amount you paid us in the twelve months before the claim or (b) EUR 50. This does not apply to liability that cannot legally be limited, such as fraud or death or personal injury caused by negligence.",
      ],
    },
    {
      heading: "14. Governing law and disputes",
      paragraphs: [
        "These terms are governed by the laws of Ireland, without regard to conflict-of-law rules. Courts in Dublin, Ireland have jurisdiction, except where consumer law gives you the right to bring a claim in your home country.",
        "Before starting formal proceedings, contact us at " +
          CONTACT +
          " so we can try to resolve the issue informally.",
      ],
    },
    {
      heading: "15. Contact",
      paragraphs: [
        `Questions about these terms: ${CONTACT}. Privacy questions: ${PRIVACY}.`,
        "To report a player, a room or a problem with the Service, email " +
          CONTACT +
          " with the room code and what happened. We review reports and may remove content or accounts.",
      ],
    },
  ],
};

export const privacy: LegalDocument = {
  slug: "privacy",
  title: "Privacy Policy",
  summary:
    "What Tessera stores, why we store it, and how to get it back or delete it.",
  effective: EFFECTIVE,
  version: "1.1",
  sections: [
    {
      heading: "1. The short version",
      bullets: [
        "We collect the minimum needed to run multiplayer games: an email, a display name, a hashed password and your game scores.",
        "Guests do not need an account. Their temporary session lives in the browser or app storage.",
        "We do not sell personal data, show ads or use advertising or analytics trackers.",
        "You can export your data or delete your account from the account page at any time.",
      ],
    },
    {
      heading: "2. Data we collect",
      paragraphs: ["When you create an account we store:"],
      bullets: [
        "your email address, used to identify your account and contact you about the Service;",
        "your display name and a generated avatar colour;",
        "a password hash made with scrypt and a random salt. We never store your password itself;",
        "the version of the terms you accepted and when you accepted it;",
        "whether you confirmed your email address, and one-time links for confirmation and password reset (stored only as hashes);",
        "a random sign-in token, stored on our side only as a SHA-256 hash, so you stay signed in for up to 30 days;",
        "a short-lived counter of failed sign-in attempts, used to slow down password guessing;",
        "your finished game results: game, score and time.",
      ],
    },
    {
      heading: "3. Guest sessions",
      paragraphs: [
        "Without an account, we create a random player ID and token and keep it on your device. The server keeps your display name, avatar, room membership, responses and scores in memory while the room exists. Rooms expire after two hours of inactivity, and a server restart clears rooms.",
      ],
    },
    {
      heading: "4. Technical data",
      paragraphs: [
        "Like any online service, our servers receive the technical data needed to answer a request: IP address, browser or app type, requested path and timestamps. We use it to operate the Service, rate-limit abuse and diagnose faults. Server logs are kept for a short operational period and are not used to build advertising profiles.",
      ],
    },
    {
      heading: "5. Why we use your data",
      bullets: [
        "To create and run your account and keep you signed in (performance of our agreement with you).",
        "To run games, calculate scores and show leaderboards (performance of our agreement).",
        "To protect the Service from abuse, cheating and attacks (our legitimate interest in a safe service).",
        "To answer support requests and legal requests (our legitimate interest and legal obligations).",
        "To tell you about material changes to the Service or these policies (legal obligation and legitimate interest).",
        "We do not send marketing email today. If we do, we will ask for consent where required and you can opt out at any time.",
      ],
    },
    {
      heading: "6. Who we share data with",
      paragraphs: [
        "Other players see your display name, avatar, in-room status, answers once revealed and score. They do not see your email address. Room screens show only public game state.",
        "We use infrastructure providers that host the servers and store the database. Our email provider, Resend, receives an email address and the message when we send a confirmation or password-reset link. These providers process data on our instructions.",
        "We may disclose data if required by law, to protect someone's safety, or as part of a merger or acquisition with notice to you.",
        "The web app requests the Inter font from Google Fonts, which means Google receives your IP address and browser details when the page loads. No other third-party embeds are used.",
      ],
    },
    {
      heading: "7. International transfers",
      paragraphs: [
        "Our providers may process data outside your country. Where that happens, we rely on appropriate safeguards such as standard contractual clauses or an adequacy decision.",
      ],
    },
    {
      heading: "8. How long we keep data",
      bullets: [
        "Account data: until you delete your account.",
        "Sign-in sessions: up to 30 days from sign-in, or until sign-out.",
        "Email verification links: 24 hours. Password reset links: 1 hour. Both stop working after one use.",
        "Failed sign-in counters: up to 15 minutes after the last attempt.",
        "Game results: up to 365 days after you play, or until you delete your account.",
        "Room state and guest sessions: in memory until the room expires or the server restarts.",
        "Aggregate counts (for example rooms created per day): kept without any identifier, and never linked to a person.",
        "Operational logs: a short period, then deleted or aggregated.",
        "Records needed for tax, fraud prevention or legal claims: as long as the law requires.",
      ],
    },
    {
      heading: "9. Security",
      paragraphs: [
        "Passwords are hashed with scrypt, session tokens are stored hashed, and traffic between your device and the server should be served over HTTPS in production. Access to production systems is limited.",
        "No service is perfectly secure. If a breach affects your personal data, we will notify you and the relevant authority where the law requires it.",
      ],
    },
    {
      heading: "10. Your rights",
      paragraphs: [
        "Depending on where you live, you may have the right to access, correct, export, delete, restrict or object to processing of your personal data, and to withdraw consent.",
        "You can exercise the main rights directly: export or delete your account from the account page. For anything else, email " +
          PRIVACY +
          ". We answer within the time the law allows, usually 30 days.",
        "You can also complain to your local data protection authority. In Ireland that is the Data Protection Commission. We would appreciate the chance to fix the issue first.",
      ],
    },
    {
      heading: "11. Children",
      paragraphs: [
        "Tessera is not directed at children under 13, and we do not knowingly collect data from them. If you believe a child under 13 has created an account, contact us and we will delete it. Where local law sets a higher digital age, that age applies and we may ask for parental consent.",
      ],
    },
    {
      heading: "12. Changes to this policy",
      paragraphs: [
        "We will update this page when our practices change. Material changes will be announced in the app or by email before they take effect, and the effective date at the top will change.",
      ],
    },
    {
      heading: "13. Contact",
      paragraphs: [
        `Data controller: ${OPERATOR}, Dublin, Ireland. Privacy questions and rights requests: ${PRIVACY}. General support: ${CONTACT}.`,
      ],
    },
  ],
};

export const cookies: LegalDocument = {
  slug: "cookies",
  title: "Cookie & storage policy",
  summary:
    "Tessera sets no cookies. This page lists the local storage the app uses and why.",
  effective: EFFECTIVE,
  version: "1.1",
  sections: [
    {
      heading: "1. We do not use cookies",
      paragraphs: [
        "Tessera does not set first-party cookies and does not use advertising, analytics or cross-site tracking cookies. There is nothing to opt in to, which is why you see a short storage notice instead of a consent wall.",
        "We count simple events such as page views, rooms created and games finished. The server stores only the event name and the day. It stores no IP address, device ID or account ID with those counts.",
      ],
    },
    {
      heading: "2. Why we use browser storage",
      paragraphs: [
        "The web app needs a small amount of local storage so a refresh does not lose your seat in a room, and so you stay signed in. This storage is essential to the feature you asked for and never leaves your device except as described below.",
      ],
      bullets: [
        "tessera.token — your sign-in or guest session token, so the realtime server can recognise you. Cleared on sign-out or account deletion.",
        "tessera.name — the display name you last typed, so forms are pre-filled.",
        "tessera.displayToken — a separate token for a screen or TV, so the display does not take over a player session.",
        "tessera.recentRooms — up to four recent room codes for quick rejoin.",
        "tessera.storageNotice — remembers that you dismissed the storage notice.",
      ],
    },
    {
      heading: "3. The mobile app",
      paragraphs: [
        "The Expo app keeps the same identifiers in secure app storage on your device. It does not use a webview cookie jar for tracking.",
      ],
    },
    {
      heading: "4. Third-party requests",
      paragraphs: [
        "The web app loads the Inter font from Google Fonts. That request shares your IP address with Google even though it sets no Tessera cookie. The favicon and all game assets are served from our own domain.",
      ],
    },
    {
      heading: "5. How to clear this data",
      bullets: [
        "Use Sign out on your account page to clear the sign-in token.",
        "Delete your account to remove the server-side profile, sessions and scores.",
        "Clear site data in your browser settings to remove everything stored for this site.",
        "On mobile, clear the app's storage in your device settings or uninstall the app.",
      ],
    },
    {
      heading: "6. Do Not Track",
      paragraphs: [
        "Because we do not track you across sites, the Service behaves the same whether or not your browser sends a Do Not Track or Global Privacy Control signal.",
      ],
    },
    {
      heading: "7. Changes",
      paragraphs: [
        "If we ever add non-essential storage, we will list it here and ask for consent where the law requires it before it is used. The effective date at the top will change.",
      ],
    },
    {
      heading: "8. Contact",
      paragraphs: [
        `Questions about storage: ${PRIVACY}. General support: ${CONTACT}.`,
      ],
    },
  ],
};

export const legalDocuments: Record<"terms" | "privacy" | "cookies", LegalDocument> = {
  terms,
  privacy,
  cookies,
};
