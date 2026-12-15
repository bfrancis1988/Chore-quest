// Parent home: a card for each family goal that was reached and not yet marked given.

import { router } from 'expo-router';

import { BigButton } from '@/components/BigButton';
import { Body, Card, SectionTitle } from '@/components/ui';
import { useFamilyGoals } from '@/lib/familyGoals';
import { useKids } from '@/lib/hooks';

export function GoalReachedCards() {
  const { goals } = useFamilyGoals();
  const kids = useKids();
  const reached = goals.filter((g) => g.status === 'reached');
  if (reached.length === 0) return null;
  return (
    <>
      <SectionTitle>{`Goal reached (${reached.length})`}</SectionTitle>
      {reached.map((g) => {
        const names = kids.data.filter((k) => g.memberIds.includes(k.id)).map((k) => k.nickname).join(' and ');
        return (
          <Card key={g.id}>
            <Body>{`🎉 ${names || 'Your kids'} reached "${g.title}"!`}</Body>
            <BigButton label="See family goals" icon="🎯" tone="leaf" onPress={() => router.push('/goals')} />
          </Card>
        );
      })}
    </>
  );
}
