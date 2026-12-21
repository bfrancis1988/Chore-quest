import { STORY, findRaidBoss } from '@chore-legends/engine';
import { Image, StyleSheet, Text, View } from 'react-native';

import { HeroAvatar } from '@/components/HeroAvatar';
import { KidScreen } from '@/components/KidScreen';
import { ProgressBar } from '@/components/ProgressBar';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Card, Fog, Title } from '@/components/ui';
import { isRaidUnlocked } from '@/lib/freeTier';
import { useCurrentRaid, usePlayers, usePremium } from '@/lib/hooks';
import { monsterPortrait } from '@/lib/monsterPortrait';
import { colors, font, fonts, space } from '@/theme/theme';

function RaidPage() {
  const premium = usePremium();
  const raid = useCurrentRaid();
  const kids = usePlayers();

  if (!isRaidUnlocked(premium)) {
    return (
      <Card style={styles.locked}>
        <Text style={styles.boss}>🐉</Text>
        <Title kid>Family Raid</Title>
        <Fog label="Not open yet" />
      </Card>
    );
  }

  const r = raid.data;
  if (!r) {
    return (
      <Card style={styles.center}>
        <Text style={styles.boss}>🥚</Text>
        <Title kid>A boss is on the way!</Title>
        <Text style={styles.note}>The Family Raid starts with the new week.</Text>
      </Card>
    );
  }

  // The island boss of the week (map-<island>-<stop>), or an older raid's pack boss.
  const boss = findRaidBoss(STORY, r.bossId);
  const portrait = monsterPortrait(r.bossId);
  const defeated = r.defeatedAt !== null || r.hp <= 0;
  const say = defeated
    ? `Hooray! Your family beat ${boss?.name ?? 'the boss'} together!`
    : `${boss?.name ?? 'The boss'} has ${r.hp} health left. Every quest you finish hits the boss!`;

  return (
    <>
      <Card style={styles.center}>
        <View style={styles.row}>
          <Title kid>Family Raid</Title>
          <ReadAloudButton text={say} accessibilityLabel="Read the raid out loud" size={52} />
        </View>
        {!defeated && portrait ? (
          <Image source={portrait} style={styles.portrait} accessibilityLabel={boss?.name ?? 'Raid boss'} accessibilityIgnoresInvertColors />
        ) : (
          <Text style={styles.boss} accessibilityLabel={boss?.name ?? 'Raid boss'}>
            {defeated ? '🏆' : (boss?.emoji ?? '🐉')}
          </Text>
        )}
        <Text style={styles.name}>{boss?.name ?? 'Raid boss'}</Text>
        <View style={{ alignSelf: 'stretch' }}>
          <ProgressBar
            value={r.hp}
            max={r.maxHp}
            caption={defeated ? 'Defeated! 🎉' : `${r.hp} / ${r.maxHp}`}
            color={colors.berry}
            height={28}
            accessibilityLabel="Boss health"
          />
        </View>
        <Text style={styles.note}>{defeated ? 'Your family did it together!' : 'Every approved quest hits the boss!'}</Text>
      </Card>

      <Title kid>Our team</Title>
      {kids.data.map((k) => {
        const dealt = r.damageBy[k.id] ?? 0;
        const cap = r.caps[k.id] ?? 0;
        return (
          <Card key={k.id} style={styles.row}>
            <HeroAvatar heroClass={k.heroClass} gender={k.gender} grownUp={k.role === 'parent'} size={56} accessibilityLabel={`${k.nickname}'s hero`} />
            <View style={{ flex: 1, gap: space.xs }}>
              <Text style={styles.kid}>{k.nickname}</Text>
              <ProgressBar
                value={dealt}
                max={Math.max(cap, 1)}
                caption={cap > 0 && dealt >= cap ? 'Max power this week! 💪' : `${dealt} hits of power`}
                color={colors.gold}
                accessibilityLabel={`${k.nickname}'s part of the raid`}
              />
            </View>
          </Card>
        );
      })}
    </>
  );
}

/** Family Raid: weekly co-op boss. Shows each kid's part, never a ranking. */
export default function Raid() {
  return <KidScreen>{() => <RaidPage />}</KidScreen>;
}

const styles = StyleSheet.create({
  locked: { alignItems: 'center', minHeight: 240, justifyContent: 'center' },
  center: { alignItems: 'center', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  boss: { fontFamily: fonts.body, fontSize: 96 },
  portrait: { width: 180, height: 180, borderRadius: 90, borderWidth: 4, borderColor: colors.gold },
  name: { fontSize: font.title, fontFamily: fonts.black, color: colors.ink },
  kid: { fontSize: font.large, fontFamily: fonts.heavy, color: colors.ink },
  note: { fontSize: font.large, fontFamily: fonts.bold, color: colors.ink, textAlign: 'center' },
});
