import { PLAYABLE_CLASSES, type Gender, type PlayableHeroClass } from '@chore-legends/engine';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { HeroAvatar } from '@/components/HeroAvatar';
import { Body, Card, Chip, ChipRow, Notice, SectionTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { friendlyError } from '@/lib/errors';
import { CLASS_LABEL } from '@/lib/heroArt';
import type { Member } from '@/lib/models';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/**
 * "Be a hero too" (Brad, Dec 20, 2026): a grown-up makes a hero of their own and plays alongside the
 * kids, with their own goals finished by Done. Grown-up art is coming; until then they use the kid art.
 */
export function GrownUpHeroCard({ me }: { me: Member | null }) {
  const [open, setOpen] = useState(false);
  const [heroClass, setHeroClass] = useState<PlayableHeroClass>(me?.player ? me.heroClass : 'knight');
  const [gender, setGender] = useState<Gender>(me?.gender ?? 'boy');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  if (!me) return null;
  const isHero = me.player;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.makeGrownUpHero({ heroClass, gender });
      setOpen(false);
      setInfo(isHero ? 'Your hero has a new look.' : 'Your hero is ready! Tap Kid mode and pick your hero to play.');
    } catch (e: unknown) {
      recordError(e, 'family.makeGrownUpHero');
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <SectionTitle>{isHero ? 'Your hero' : 'Be a hero too'}</SectionTitle>
      {info ? <Notice tone="ok">{info}</Notice> : null}
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {isHero && !open ? (
        <View style={styles.me}>
          <HeroAvatar heroClass={me.heroClass} gender={me.gender} size={72} accessibilityLabel={`${me.nickname}'s hero`} />
          <Body style={{ flex: 1 }}>Play next to your kids: tap Kid mode and pick your hero. Add goals for yourself under Chores, "Who?".</Body>
        </View>
      ) : null}
      {!isHero && !open ? (
        <Body>Join the adventure with your own hero. Set your own goals, tap Done when you finish, and fight the Family Raid boss with your kids.</Body>
      ) : null}
      {open ? (
        <>
          <View style={styles.heroes}>
            {PLAYABLE_CLASSES.map((c) => (
              <Pressable
                key={c}
                accessibilityRole="radio"
                accessibilityState={{ selected: heroClass === c }}
                accessibilityLabel={`${CLASS_LABEL[c]} hero`}
                onPress={() => setHeroClass(c)}
                style={[styles.hero, heroClass === c && styles.heroOn]}
              >
                <HeroAvatar heroClass={c} gender={gender} size={64} accessibilityLabel={CLASS_LABEL[c]} />
                <Text style={styles.heroLabel}>{CLASS_LABEL[c]}</Text>
              </Pressable>
            ))}
          </View>
          <ChipRow>
            {(['boy', 'girl'] as const).map((g) => (
              <Chip key={g} label={g === 'boy' ? 'Dad look' : 'Mom look'} selected={gender === g} onPress={() => setGender(g)} />
            ))}
          </ChipRow>
          <Body style={styles.note}>Grown-up hero art is on the way. For now your hero uses the same pictures as the kids.</Body>
          <BigButton label={isHero ? 'Save my look' : 'Make my hero'} icon="🛡️" tone="leaf" busy={busy} disabled={busy} onPress={save} />
          <BigButton label="Cancel" tone="parchment" onPress={() => setOpen(false)} />
        </>
      ) : (
        <BigButton label={isHero ? 'Change my look' : 'Be a hero too'} icon="🛡️" tone="royal" onPress={() => setOpen(true)} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  heroes: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  hero: {
    width: 96,
    alignItems: 'center',
    gap: 4,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 3,
    borderColor: colors.parchmentDeep,
    backgroundColor: colors.white,
  },
  heroOn: { borderColor: colors.royal, backgroundColor: colors.royalLight },
  heroLabel: { fontSize: font.body, fontFamily: fonts.bold, color: colors.ink },
  note: { fontSize: font.small, color: colors.inkSoft },
});
