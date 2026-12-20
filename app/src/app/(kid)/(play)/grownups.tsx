import { Redirect } from 'expo-router';

/** The Grown-ups tab never shows a screen of its own: pressing it opens the PIN pad (see _layout). */
export default function GrownUps() {
  return <Redirect href="/unlock" />;
}
