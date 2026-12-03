import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Terms — SoundTwin" };

export default function Terms() {
  return (
    <LegalPage title="Terms of use" updated="3 December 2026">
      <p>By using SoundTwin you agree to these terms. If you don&apos;t agree, please don&apos;t use the app.</p>

      <h2>The service</h2>
      <p>
        SoundTwin is a free, non-commercial app that compares listening data from Last.fm. Match scores are a fun estimate, not a
        promise of anything. Features may change or stop at any time.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You log in with your own Last.fm account and must be at least 13 years old (or the minimum age in your country).</li>
        <li>Keep your profile honest: don&apos;t impersonate anyone.</li>
      </ul>

      <h2>Behaviour</h2>
      <ul>
        <li>No harassment, hate, spam or illegal content.</li>
        <li>Don&apos;t try to break, scrape or overload the service.</li>
        <li>We may suspend accounts that break these rules.</li>
      </ul>

      <h2>Third parties</h2>
      <p>
        SoundTwin uses the Last.fm API and links to Spotify. It is not affiliated with, endorsed or sponsored by Spotify or Last.fm.
        Their own terms apply to your use of their services.
      </p>

      <h2>No warranty</h2>
      <p>The app is provided &ldquo;as is&rdquo;, without warranties of any kind, to the extent the law allows.</p>
    </LegalPage>
  );
}
