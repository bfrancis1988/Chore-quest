import type { ReactNode } from 'react';

import { KidHeader } from '@/components/KidHeader';
import { Scene } from '@/components/Scene';
import { Body } from '@/components/ui';
import { useHero, usePlayers } from '@/lib/hooks';
import type { Hero, Member } from '@/lib/models';
import { useSession } from '@/lib/session';

/** Kid screen shell: sky backdrop + header; children get the selected kid and hero. */
export function KidScreen({ children }: { children: (kid: Member, hero: Hero | null) => ReactNode }) {
  const selectedKidId = useSession((s) => s.selectedKidId);
  const kids = usePlayers();
  const kid = kids.data.find((k) => k.id === selectedKidId) ?? null;
  const hero = useHero(selectedKidId);
  return (
    <Scene variant="kid">
      {kid ? (
        <>
          <KidHeader kid={kid} hero={hero} />
          {children(kid, hero)}
        </>
      ) : (
        <Body>{kids.loading ? 'Loading your hero...' : 'Tap your hero to start.'}</Body>
      )}
    </Scene>
  );
}
