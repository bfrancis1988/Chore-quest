import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { ParentHeader, ParentPhoneOnly } from '@/components/ParentHeader';
import { Scene } from '@/components/Scene';
import { Body, Card, Chip, ChipRow, Field, Notice, SectionTitle } from '@/components/ui';
import { api, type RedemptionDecision } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { addReward, setRewardActive } from '@/lib/data';
import { friendlyError } from '@/lib/errors';
import { FREE_TIER, canAddReward, isRewardKindAvailable, rewardsLeft } from '@/lib/freeTier';
import { useFid, useHeroes, useKids, usePremium, useRedemptions, useRewards } from '@/lib/hooks';
import { REWARD_KINDS, type RewardKind } from '@/lib/models';
import { pinForCallable } from '@/lib/policy';
import { useSession } from '@/lib/session';
import { colors, font, fonts, radius, space, touch } from '@/theme/theme';
import { isPurchasesAvailable } from '@/lib/purchases';
import { EmptyState } from '@/components/EmptyState';

const KIND_LABEL: Record<RewardKind, string> = {
  treat: 'Treat',
  screenTime: 'Screen time',
  allowance: 'Allowance',
  outing: 'Outing',
  other: 'Other',
};
const KIND_ICON: Record<RewardKind, string> = { treat: '🍪', screenTime: '📺', allowance: '🪙', outing: '🎡', other: '🎁' };

/** Rewards: the Stars vault (balances), reward list, and redemption requests. */
export default function Rewards() {
  const fid = useFid();
  const role = useSession((s) => s.role);
  const premium = usePremium();
  const rewards = useRewards();
  const redemptions = useRedemptions();
  const kids = useKids();
  const heroes = useHeroes();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<RewardKind>('treat');
  const [stars, setStars] = useState('10');
  const [minutes, setMinutes] = useState('30');
  const [dollars, setDollars] = useState('1');

  const active = rewards.data.filter((r) => r.active);
  const rewardById = useMemo(() => new Map(rewards.data.map((r) => [r.id, r])), [rewards.data]);
  const kidById = useMemo(() => new Map(kids.data.map((k) => [k.id, k])), [kids.data]);
  const requests = redemptions.data
    .filter((r) => r.status === 'requested')
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const canEdit = role === 'parent';
  const allowedToAdd = canAddReward(active.length, premium);

  const decide = async (id: string, decision: RedemptionDecision) => {
    setBusy(id);
    setError(null);
    try {
      const s = useSession.getState();
      await api.decideRedemption({ id, decision, pin: pinForCallable(s.role, s.devicePin) });
    } catch (e: unknown) {
      recordError(e, 'rewards.decide');
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const add = async () => {
    if (!fid) return;
    setBusy('add');
    setError(null);
    try {
      await addReward(fid, {
        title,
        icon: KIND_ICON[kind],
        starCost: Number.parseInt(stars, 10) || 1,
        kind,
        minutes: kind === 'screenTime' ? Number.parseInt(minutes, 10) || 0 : undefined,
        cents: kind === 'allowance' ? Math.round((Number.parseFloat(dollars) || 0) * 100) : undefined,
      });
      setTitle('');
    } catch (e: unknown) {
      recordError(e, 'rewards.add');
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Scene>
      <ParentHeader title="Rewards" />
      {error ? <Notice tone="warn">{error}</Notice> : null}

      <Card>
        <SectionTitle>Family goals</SectionTitle>
        <Body>Big goals in your own words, like a game console after 100 big chores. Only grown-ups see them.</Body>
        <BigButton label="Family goals" icon="🎯" tone="royal" onPress={() => router.push('/goals')} />
      </Card>

      <SectionTitle>Requests ({requests.length})</SectionTitle>
      {requests.length === 0 ? (
        <EmptyState art="🎁" title="No reward requests yet" body="When a kid spends stars on a reward, it shows up here for you to say yes." />
      ) : null}
      {requests.map((r) => {
        const reward = rewardById.get(r.rewardId);
        return (
          <Card key={r.id} style={styles.row}>
            <Text style={styles.icon}>{reward?.icon ?? '🎁'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{reward?.title ?? 'Reward'}</Text>
              <Text style={styles.meta}>
                {kidById.get(r.memberId)?.nickname ?? 'Kid'} · {r.starCost}⭐
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Decline ${reward?.title ?? 'reward'} (stars go back)`}
              disabled={busy !== null}
              onPress={() => decide(r.id, 'decline')}
              style={[styles.small, styles.no]}
            >
              <Text style={styles.smallText}>Not now</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Grant ${reward?.title ?? 'reward'}`}
              disabled={busy !== null}
              onPress={() => decide(r.id, 'grant')}
              style={[styles.small, styles.yes]}
            >
              <Text style={[styles.smallText, { color: colors.white }]}>Grant</Text>
            </Pressable>
          </Card>
        );
      })}

      <SectionTitle>Stars vault</SectionTitle>
      <Card>
        {kids.data.map((k) => (
          <View key={k.id} style={styles.row}>
            <Text style={[styles.title, { flex: 1 }]}>{k.nickname}</Text>
            <Text style={styles.title}>{heroes.data.find((h) => h.id === k.id)?.stars ?? 0} ⭐</Text>
          </View>
        ))}
        {kids.data.length === 0 ? (
          <EmptyState art="⭐" title="Stars start with kids" action={{ label: 'Add your kids', icon: '🛡️', onPress: () => router.push('/family') }} />
        ) : null}
      </Card>

      <SectionTitle>
        Rewards ({active.length}
        {premium ? '' : ` of ${FREE_TIER.maxRewards} free`})
      </SectionTitle>
      {active.map((r) => (
        <Card key={r.id} style={styles.row}>
          <Text style={styles.icon}>{r.icon}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{r.title}</Text>
            <Text style={styles.meta}>
              {r.starCost}⭐ · {KIND_LABEL[r.kind]}
              {r.minutes ? ` · ${r.minutes} min` : ''}
              {r.cents ? ` · $${(r.cents / 100).toFixed(2)}` : ''}
            </Text>
          </View>
          {canEdit && fid ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${r.title}`}
              onPress={() =>
                setRewardActive(fid, r.id, false).catch((e: unknown) => setError(friendlyError(e)))
              }
              style={[styles.small, styles.no]}
            >
              <Text style={styles.smallText}>Remove</Text>
            </Pressable>
          ) : null}
        </Card>
      ))}

      {!canEdit ? (
        <ParentPhoneOnly what="add rewards" />
      ) : allowedToAdd ? (
        <Card>
          <SectionTitle>Add a reward</SectionTitle>
          <Field label="Reward" value={title} onChangeText={setTitle} maxLength={40} placeholder="Pick the movie" />
          <ChipRow>
            {REWARD_KINDS.map((k) => {
              const available = isRewardKindAvailable(k, premium);
              return (
                <Chip
                  key={k}
                  icon={KIND_ICON[k]}
                  label={available ? KIND_LABEL[k] : `${KIND_LABEL[k]} (Pass)`}
                  selected={kind === k}
                  disabled={!available}
                  onPress={() => setKind(k)}
                />
              );
            })}
          </ChipRow>
          <Field label="Stars needed" value={stars} onChangeText={(t) => setStars(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} />
          {kind === 'screenTime' ? (
            <Field label="Minutes" value={minutes} onChangeText={(t) => setMinutes(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} />
          ) : null}
          {kind === 'allowance' ? (
            <Field label="Amount ($)" value={dollars} onChangeText={(t) => setDollars(t.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" maxLength={6} />
          ) : null}
          {!premium ? <Body>{rewardsLeft(active.length, premium)} free rewards left.</Body> : null}
          <BigButton
            label="Add reward"
            icon="🎁"
            tone="leaf"
            busy={busy === 'add'}
            disabled={busy !== null || title.trim().length === 0 || !isRewardKindAvailable(kind, premium)}
            onPress={add}
          />
        </Card>
      ) : (
        <Card>
          <Body>The free plan has up to {FREE_TIER.maxRewards} rewards. Family Pass unlocks unlimited rewards plus screen-time and allowance tracking.</Body>
          {isPurchasesAvailable() ? (
            <BigButton label="See Family Pass" icon="👑" tone="gold" onPress={() => router.push('/paywall')} />
          ) : null}
        </Card>
      )}
    </Scene>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { fontFamily: fonts.body, fontSize: 30 },
  title: { fontSize: font.large, fontFamily: fonts.heavy, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: font.small, color: colors.inkSoft },
  small: {
    minHeight: touch.parent,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    justifyContent: 'center',
    borderWidth: 2,
  },
  no: { backgroundColor: colors.white, borderColor: colors.parchmentEdge },
  yes: { backgroundColor: colors.leaf, borderColor: colors.leafDark },
  smallText: { fontSize: font.body, fontFamily: fonts.heavy, color: colors.ink },
});
