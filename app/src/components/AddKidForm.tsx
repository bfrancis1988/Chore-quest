import { PLAYABLE_CLASSES, type AgeBand, type Gender, type PlayableHeroClass } from '@chore-legends/engine';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { HeroAvatar } from '@/components/HeroAvatar';
import { Card, Chip, ChipRow, Field, Notice, SectionTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { friendlyError } from '@/lib/errors';
import { CLASS_LABEL } from '@/lib/heroArt';
import { colors, font, fonts, radius, space } from '@/theme/theme';

const AGE_BANDS: readonly AgeBand[] = ['5-6', '7-9', '10-12'];
const GENDERS: readonly Gender[] = ['boy', 'girl'];

/** Kid profile = nickname + preset avatar (class + gender) + age band. No email, photo or birthday. */
export function AddKidForm({ onAdded }: { onAdded?: (mid: string) => void }) {
  const [nickname, setNickname] = useState('');
  const [heroClass, setHeroClass] = useState<PlayableHeroClass>('knight');
  const [gender, setGender] = useState<Gender>('boy');
  const [ageBand, setAgeBand] = useState<AgeBand>('7-9');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      const out = await api.addKid({ nickname: nickname.trim(), heroClass, gender, ageBand });
      setNickname('');
      onAdded?.(out.mid);
    } catch (e: unknown) {
      recordError(e, 'family.addKid');
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <SectionTitle>Add a kid</SectionTitle>
      <Field label="Nickname (no real names needed)" value={nickname} onChangeText={setNickname} maxLength={16} />
      <Text style={styles.label}>Hero</Text>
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
        {GENDERS.map((g) => (
          <Chip key={g} label={g === 'boy' ? 'Boy hero' : 'Girl hero'} selected={gender === g} onPress={() => setGender(g)} />
        ))}
      </ChipRow>
      <Text style={styles.label}>Age</Text>
      <ChipRow>
        {AGE_BANDS.map((b) => (
          <Chip key={b} label={b} accessibilityLabel={`Age ${b}`} selected={ageBand === b} onPress={() => setAgeBand(b)} />
        ))}
      </ChipRow>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      <BigButton
        label="Add kid"
        icon="➕"
        tone="leaf"
        busy={busy}
        disabled={busy || nickname.trim().length === 0}
        onPress={add}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: font.body, fontFamily: fonts.bold, color: colors.ink },
  // Five classes: wrap onto two rows on narrow phones.
  heroes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  hero: {
    alignItems: 'center',
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 3,
    borderColor: 'transparent',
    gap: space.xs,
  },
  heroOn: { borderColor: colors.royal, backgroundColor: colors.royalLight },
  heroLabel: { fontSize: font.body, fontFamily: fonts.bold, color: colors.ink },
});
