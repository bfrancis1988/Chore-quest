import { router } from 'expo-router';

import { Scene } from '@/components/Scene';
import { StarterPackPicker } from '@/components/StarterPackPicker';
import { Body, Title } from '@/components/ui';
import { useFid, useKids } from '@/lib/hooks';
import { space } from '@/theme/theme';

/** Step 3: pick starter chores by age band; they are assigned right away. */
export default function StarterChores() {
  const fid = useFid();
  const kids = useKids();
  return (
    <Scene contentStyle={{ paddingTop: space.xxl * 2 }}>
      <Title>Pick starter chores</Title>
      <Body>We picked a few to start. Tap to change. You can edit chores any time.</Body>
      {fid ? (
        <StarterPackPicker fid={fid} kids={kids.data} saveLabel="Assign chores" onSaved={() => router.replace('/done')} />
      ) : null}
    </Scene>
  );
}
