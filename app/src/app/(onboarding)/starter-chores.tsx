import { router } from 'expo-router';

import { Scene } from '@/components/Scene';
import { StoryHeader } from '@/components/StoryHeader';
import { StarterPackPicker } from '@/components/StarterPackPicker';
import { useFid, useKids } from '@/lib/hooks';

/** Step 3: pick starter chores by age band; they are assigned right away. */
export default function StarterChores() {
  const fid = useFid();
  const kids = useKids();
  return (
    <Scene>
      <StoryHeader title="Pick starter chores" subtitle="We picked a few to start. Tap to change. You can edit chores any time." />
      {fid ? (
        <StarterPackPicker fid={fid} kids={kids.data} saveLabel="Assign chores" onSaved={() => router.replace('/done')} />
      ) : null}
    </Scene>
  );
}
