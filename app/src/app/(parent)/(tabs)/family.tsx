import { raidTarget, type Weekday } from '@chore-legends/engine';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AddKidForm } from '@/components/AddKidForm';
import { BigButton } from '@/components/BigButton';
import { EditKidPanel } from '@/components/EditKidPanel';
import { HeroAvatar } from '@/components/HeroAvatar';
import { PairDeviceCard } from '@/components/PairDeviceCard';
import { ParentHeader, ParentPhoneOnly } from '@/components/ParentHeader';
import { Scene } from '@/components/Scene';
import { Body, Card, Chip, ChipRow, Notice, SectionTitle, Stepper } from '@/components/ui';
import { api } from '@/lib/api';
import { weekdayShort } from '@/lib/completion';
import { recordError } from '@/lib/crash';
import { updateKidProfile } from '@/lib/data';
import { friendlyError } from '@/lib/errors';
import { CLASS_LABEL } from '@/lib/heroArt';
import { useFid, useHeroes, useKids, useMembers } from '@/lib/hooks';
import type { Member } from '@/lib/models';
import { useSession } from '@/lib/session';
import { colors, font, fonts, space } from '@/theme/theme';
import { EmptyState } from '@/components/EmptyState';
import { GrownUpHeroCard } from '@/components/GrownUpHeroCard';
import { InviteGrownUpCard } from '@/components/InviteGrownUpCard';
import { GrownUpsCard } from '@/components/GrownUpsCard';

const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];

function KidCard({ kid, level, canEdit, onError, onInfo }: { kid: Member; level: number; canEdit: boolean; onError: (m: string) => void; onInfo: (m: string) => void }) {
  const fid = useFid();
  const [editing, setEditing] = useState(false);
  const target = kid.weeklyTarget > 0 ? kid.weeklyTarget : raidTarget(kid.ageBand);

  const patch = (p: Parameters<typeof updateKidProfile>[2]) => {
    if (!fid) return;
    updateKidProfile(fid, kid.id, p).catch((e: unknown) => {
      recordError(e, 'family.updateKid');
      onError(friendlyError(e));
    });
  };

  const toggleRest = (d: Weekday) => {
    const next = kid.restDays.includes(d) ? kid.restDays.filter((x) => x !== d) : [...kid.restDays, d];
    patch({ restDays: next });
  };

  return (
    <Card>
      <View style={styles.row}>
        <HeroAvatar heroClass={kid.heroClass} gender={kid.gender} grownUp={kid.role === 'parent'} level={level} size={64} accessibilityLabel={`${kid.nickname}'s hero`} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{kid.nickname}</Text>
          <Text style={styles.meta}>
            {CLASS_LABEL[kid.heroClass]} · age {kid.ageBand} · level {level}
          </Text>
        </View>
        {canEdit && !editing ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${kid.nickname}`} onPress={() => setEditing(true)} style={styles.edit}>
            <Text style={styles.editText}>✏️ Edit</Text>
          </Pressable>
        ) : null}
      </View>
      {editing ? (
        <EditKidPanel
          kid={kid}
          onDone={(m) => {
            setEditing(false);
            if (m) onInfo(m);
          }}
        />
      ) : null}
      <Stepper
        label="Weekly chore target (Family Raid)"
        value={target}
        min={1}
        max={50}
        disabled={!canEdit}
        onChange={(v) => patch({ weeklyTarget: v })}
      />
      <Text style={styles.label}>Rest days (count toward the weekly goal)</Text>
      <ChipRow>
        {WEEKDAYS.map((d) => (
          <Chip
            key={d}
            label={weekdayShort(d)}
            accessibilityLabel={`Rest day ${weekdayShort(d)} for ${kid.nickname}`}
            selected={kid.restDays.includes(d)}
            disabled={!canEdit}
            onPress={() => toggleRest(d)}
          />
        ))}
      </ChipRow>
    </Card>
  );
}

/** Family: kids, weekly targets, rest days, add a kid, pair a device, restore 1.x heroes. */
export default function Family() {
  const role = useSession((s) => s.role);
  const emailVerified = useSession((s) => s.emailVerified);
  const uid = useSession((s) => s.uid);
  const members = useMembers();
  const kids = useKids();
  const heroes = useHeroes();
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canEdit = role === 'parent';

  const claimLegacy = async () => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const out = await api.claimLegacy({});
      setInfo(out.restored ? `Welcome back! ${out.restored} hero(es) restored with the Founder's Crest.` : 'No 1.x heroes found for this email.');
    } catch (e: unknown) {
      recordError(e, 'family.claimLegacy');
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Scene>
      <ParentHeader title="Family" />
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {info ? <Notice tone="ok">{info}</Notice> : null}
      <SectionTitle>Kids</SectionTitle>
      {kids.data.length === 0 ? (
        <EmptyState art="🛡️" title="Every legend needs a hero" body="Add your first kid just below. Each kid picks a hero to play." />
      ) : null}
      {kids.data.map((k) => (
        <KidCard
          key={k.id}
          kid={k}
          level={heroes.data.find((h) => h.id === k.id)?.level ?? 1}
          canEdit={canEdit}
          onError={setError}
          onInfo={setInfo}
        />
      ))}
      {canEdit ? <GrownUpHeroCard me={members.data.find((m) => m.id === uid) ?? null} /> : null}
      {canEdit ? (
        <>
          <AddKidForm />
          <GrownUpsCard members={members.data} myId={uid} />
          <InviteGrownUpCard />
          <PairDeviceCard />
          <Card>
            <SectionTitle>Played Chore Legends 1.x?</SectionTitle>
            <Body>Bring back your kids' heroes from the old app. Sign in with the same verified email you used before.</Body>
            <BigButton
              label="Restore 1.x heroes"
              icon="🏅"
              tone="parchment"
              busy={busy}
              disabled={busy || !emailVerified}
              onPress={claimLegacy}
            />
            {!emailVerified ? <Body>Your email is not verified yet.</Body> : null}
          </Card>
        </>
      ) : (
        <ParentPhoneOnly what="add kids or pair devices" />
      )}
    </Scene>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { fontSize: font.title, fontFamily: fonts.black, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: font.small, color: colors.inkSoft },
  label: { fontSize: font.body, fontFamily: fonts.bold, color: colors.ink },
  edit: { paddingVertical: space.sm, paddingHorizontal: space.md, borderRadius: 12, borderWidth: 2, borderColor: colors.gold, backgroundColor: colors.parchment, minHeight: 44, justifyContent: 'center' },
  editText: { fontFamily: fonts.heavy, fontSize: font.body, color: colors.royalDark },
});
