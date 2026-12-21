import { PLAYABLE_CLASSES, type AgeBand, type Gender, type PlayableHeroClass } from '@chore-legends/engine';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { HeroAvatar } from '@/components/HeroAvatar';
import { Body, Chip, ChipRow, Field, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { errorCode, friendlyError } from '@/lib/errors';
import { CLASS_LABEL } from '@/lib/heroArt';
import type { Member } from '@/lib/models';
import { colors, font, fonts, radius, space } from '@/theme/theme';

const AGE_BANDS: readonly AgeBand[] = ['5-6', '7-9', '10-12'];
const GENDERS: readonly Gender[] = ['boy', 'girl'];

/**
 * Edit or remove a kid (Brad, Dec 21): change the nickname, hero, look or age, or take the kid out of
 * the family. Removing deletes their hero and progress for good, so the grown-up types the name first.
 */
export function EditKidPanel({ kid, onDone }: { kid: Member; onDone: (message: string | null) => void }) {
  const [nickname, setNickname] = useState(kid.nickname);
  const [heroClass, setHeroClass] = useState<PlayableHeroClass>(kid.heroClass as PlayableHeroClass);
  const [gender, setGender] = useState<Gender>(kid.gender);
  const [ageBand, setAgeBand] = useState<AgeBand>(kid.ageBand);
  const [removing, setRemoving] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = nickname.trim();
  const changed = name !== kid.nickname || heroClass !== kid.heroClass || gender !== kid.gender || ageBand !== kid.ageBand;
  const confirmOk = confirm.trim().toLocaleLowerCase() === kid.nickname.trim().toLocaleLowerCase();

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.updateKid({
        memberId: kid.id,
        ...(name !== kid.nickname ? { nickname: name } : {}),
        ...(heroClass !== kid.heroClass ? { heroClass } : {}),
        ...(gender !== kid.gender ? { gender } : {}),
        ...(ageBand !== kid.ageBand ? { ageBand } : {}),
      });
      onDone(`${name} is updated.`);
    } catch (e: unknown) {
      recordError(e, 'family.updateKid');
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.removeKid({ memberId: kid.id, confirm: confirm.trim() });
      onDone(`${kid.nickname} was removed from the family.`);
    } catch (e: unknown) {
      if (errorCode(e) !== 'failed-precondition') recordError(e, 'family.removeKid');
      setError(errorCode(e) === 'failed-precondition' ? `Type ${kid.nickname} exactly to remove.` : friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  if (removing) {
    return (
      <View style={styles.box}>
        <Text style={styles.warnTitle}>Remove {kid.nickname}?</Text>
        <Body>
          This deletes {kid.nickname}'s hero, gear, pet, map progress, finished quests and reward requests. It can't be undone. Chores
          and family goals stay; {kid.nickname} is just taken off them.
        </Body>
        <Field label={`Type ${kid.nickname} to confirm`} value={confirm} onChangeText={setConfirm} maxLength={40} autoCapitalize="none" />
        {error ? <Notice tone="warn">{error}</Notice> : null}
        <BigButton label={`Remove ${kid.nickname}`} icon="🗑️" tone="berry" busy={busy} disabled={busy || !confirmOk} onPress={remove} />
        <BigButton label="Keep them" tone="parchment" disabled={busy} onPress={() => { setRemoving(false); setConfirm(''); setError(null); }} />
      </View>
    );
  }

  return (
    <View style={styles.box}>
      <Field label="Nickname" value={nickname} onChangeText={setNickname} maxLength={16} />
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
            <HeroAvatar heroClass={c} gender={gender} size={56} accessibilityLabel={CLASS_LABEL[c]} />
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
      <Body style={styles.note}>Changing the hero keeps all gear, gold and progress.</Body>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      <BigButton label="Save changes" icon="✅" tone="leaf" busy={busy} disabled={busy || !changed || name.length === 0} onPress={save} />
      <BigButton label="Cancel" tone="parchment" disabled={busy} onPress={() => onDone(null)} />
      <BigButton label={`Remove ${kid.nickname} from the family`} icon="🗑️" tone="parchment" disabled={busy} onPress={() => { setRemoving(true); setError(null); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.md, marginTop: space.sm },
  label: { fontSize: font.body, fontFamily: fonts.bold, color: colors.ink },
  heroes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  hero: { alignItems: 'center', padding: space.xs, borderRadius: radius.md, borderWidth: 3, borderColor: 'transparent', gap: 2 },
  heroOn: { borderColor: colors.royal, backgroundColor: colors.royalLight },
  heroLabel: { fontSize: font.small, fontFamily: fonts.bold, color: colors.ink },
  note: { fontSize: font.small, color: colors.inkSoft },
  warnTitle: { fontFamily: fonts.display, fontSize: font.title, color: colors.berryDark },
});
