import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Privacy — SoundTwin" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="3 December 2026">
      <p>SoundTwin matches people by music taste. This page explains what we collect, why, and how to remove it.</p>

      <h2>What we collect</h2>
      <ul>
        <li>Your Last.fm username, display name and profile picture.</li>
        <li>A Last.fm session key, stored encrypted, so we can read your listening data.</li>
        <li>Your listening data from Last.fm: top artists, top tracks, genre tags, total plays, the times of day you listen, and your most recent track.</li>
        <li>The city you choose. We never ask for GPS or your address.</li>
        <li>Who you follow, and your privacy settings.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To compute match scores between you and other users, and to show your twin and close matches.</li>
        <li>To show other signed-in users your display name, city, top artists, top tracks and genres on match and compare screens.</li>
        <li>We do not sell your data or use it for advertising.</li>
      </ul>

      <h2>Your controls</h2>
      <ul>
        <li><b>Hide me from matching</b> removes you from every twin list.</li>
        <li><b>Hide my live listening</b> and <b>private mode</b> stop others from seeing what you play.</li>
        <li><b>Delete account</b> in Settings permanently deletes your profile, matches and follows.</li>
        <li>You can also revoke SoundTwin&apos;s access at any time in your Last.fm settings under Applications.</li>
      </ul>

      <h2>Where it is stored</h2>
      <p>Data is stored with Supabase (database) and the app runs on Vercel. Listening data comes from Last.fm under its API terms.</p>

      <h2>Contact</h2>
      <p>Questions or deletion requests: contact the SoundTwin owner (add an email address here before launch).</p>
    </LegalPage>
  );
}
