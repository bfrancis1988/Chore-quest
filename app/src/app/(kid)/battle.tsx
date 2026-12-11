import {
  TIER_NAMES,
  applyAction,
  availableActions,
  battleDrop,
  battleRewards,
  createBattle,
  gearName,
  type BattleAction,
  type BattleLogEntry,
  type BattleState,
} from '@chore-legends/engine';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { BigButton } from '@/components/BigButton';
import { HeroAvatar } from '@/components/HeroAvatar';
import { ProgressBar } from '@/components/ProgressBar';
import { Scene } from '@/components/Scene';
import { Card, Notice, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { useBattleStore, type ActiveBattle } from '@/lib/battleStore';
import { recordError } from '@/lib/crash';
import { kidFriendlyError } from '@/lib/errors';
import { useKids } from '@/lib/hooks';
import { readAloud } from '@/lib/speech';
import { GearIcon } from '@/components/GearIcon';
import { TIER_COLOR } from '@/lib/heroArt';
import { monsterPortrait } from '@/lib/monsterPortrait';
import { colors, font, space } from '@/theme/theme';

const ACTION_UI: Record<BattleAction, { label: string; icon: string; tone: 'gold' | 'royal' | 'leaf' }> = {
  strike: { label: 'Strike', icon: '⚔️', tone: 'gold' },
  skill: { label: 'Skill', icon: '✨', tone: 'royal' },
  companion: { label: 'Companion', icon: '🐾', tone: 'leaf' },
};

function useShake() {
  const x = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const shake = useCallback(() => {
    x.value = withSequence(
      withTiming(-12, { duration: 50 }),
      withRepeat(withTiming(12, { duration: 90 }), 3, true),
      withTiming(0, { duration: 50 }),
    );
  }, [x]);
  return { style, shake };
}

function useFloat() {
  const y = useSharedValue(0);
  const opacity = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: y.value }] }));
  const pop = useCallback(() => {
    y.value = 0;
    opacity.value = 1;
    y.value = withTiming(-40, { duration: 650 });
    opacity.value = withSequence(withTiming(1, { duration: 400 }), withTiming(0, { duration: 250 }));
  }, [y, opacity]);
  return { style, pop };
}

type FinishState = { status: 'idle' } | { status: 'sending' } | { status: 'done' } | { status: 'error'; message: string };

function Battle({ active }: { active: ActiveBattle }) {
  const kids = useKids();
  const kid = kids.data.find((k) => k.id === active.memberId) ?? null;
  const initial = useMemo(
    () => createBattle({ seed: active.seed, hero: active.hero, monster: active.monster }),
    [active],
  );
  const [state, setState] = useState<BattleState>(initial);
  const actionsRef = useRef<BattleAction[]>([]);
  const [animating, setAnimating] = useState(false);
  const [lastHero, setLastHero] = useState<BattleLogEntry | null>(null);
  const [lastMonster, setLastMonster] = useState<BattleLogEntry | null>(null);
  const [finish, setFinish] = useState<FinishState>({ status: 'idle' });
  const portrait = monsterPortrait(active.monster.id);
  const monsterShake = useShake();
  const heroShake = useShake();
  const monsterFloat = useFloat();
  const heroFloat = useFloat();

  const over = state.status !== 'open';
  const won = state.status === 'won';
  const rewards = battleRewards(active.monster, won);
  // Same seed-based drop the server records, so it can show right away.
  const drop = over ? battleDrop(active.seed, active.monster, won) : null;

  const sendFinish = useCallback(async () => {
    setFinish({ status: 'sending' });
    try {
      await api.finishBattle({ battleId: active.battleId, actions: actionsRef.current });
      setFinish({ status: 'done' });
    } catch (e: unknown) {
      recordError(e, 'kid.finishBattle');
      setFinish({ status: 'error', message: kidFriendlyError(e) });
    }
  }, [active.battleId]);

  useEffect(() => {
    if (!over || finish.status !== 'idle') return;
    sendFinish().catch(() => undefined);
    readAloud(
      won
        ? `Victory! You beat ${active.monster.name}!${drop ? ` You found a ${TIER_NAMES[drop.tier]} ${gearName(drop.slot, drop.tier)}!` : ''}`
        : `${active.monster.name} ran away this time. You still found ${rewards.gold} gold!`,
    );
  }, [over, finish.status, sendFinish, won, active.monster.name, rewards.gold, drop]);

  const act = (action: BattleAction) => {
    if (over || animating) return;
    let next: BattleState;
    try {
      next = applyAction(state, action);
    } catch (e: unknown) {
      recordError(e, 'kid.applyAction');
      return;
    }
    // Only legal actions are recorded; once the battle ends, no more actions are sent.
    actionsRef.current = [...actionsRef.current, action];
    const entries = next.log.slice(state.log.length);
    const heroEntry = entries.find((e) => e.actor === 'hero') ?? null;
    const monsterEntry = entries.find((e) => e.actor === 'monster') ?? null;
    setAnimating(true);
    setLastHero(heroEntry);
    setLastMonster(null);
    monsterShake.shake();
    monsterFloat.pop();
    Haptics.impactAsync(heroEntry?.crit ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium).catch(
      () => undefined,
    );
    // Show the hero's hit first, then the monster's answer.
    setState(monsterEntry ? { ...next, heroHp: state.heroHp, status: 'open' } : next);
    setTimeout(() => {
      if (monsterEntry) {
        setLastMonster(monsterEntry);
        heroShake.shake();
        heroFloat.pop();
      }
      setState(next);
      setAnimating(false);
    }, monsterEntry ? 550 : 150);
  };

  const actions = availableActions(state);
  const hp = state.heroStats.maxHp;

  return (
    <Scene variant="kid" scroll>
      <Card style={styles.side}>
        <Animated.View style={[styles.center, monsterShake.style]}>
          {portrait ? (
            <Image source={portrait} style={styles.portrait} accessibilityLabel={active.monster.name} accessibilityIgnoresInvertColors />
          ) : (
            <Text style={styles.monster} accessibilityLabel={active.monster.name}>
              {active.monster.emoji}
            </Text>
          )}
          <Animated.Text style={[styles.float, monsterFloat.style]}>
            {lastHero ? `-${lastHero.damage}${lastHero.crit ? ' CRIT!' : ''}` : ''}
          </Animated.Text>
        </Animated.View>
        <Text style={styles.name}>
          {state.monster.boss ? '👑 ' : ''}
          {state.monster.name}
        </Text>
        <ProgressBar
          value={state.monsterHp}
          max={state.monster.maxHp}
          caption={`${state.monsterHp} / ${state.monster.maxHp}`}
          color={colors.berry}
          accessibilityLabel={`${state.monster.name} health`}
        />
      </Card>

      <Card style={styles.side}>
        <Animated.View style={[styles.center, heroShake.style]}>
          {kid ? (
            <HeroAvatar heroClass={kid.heroClass} gender={kid.gender} level={active.hero.level} size={110} accessibilityLabel="Your hero" />
          ) : null}
          <Animated.Text style={[styles.float, heroFloat.style]}>{lastMonster ? `-${lastMonster.damage}` : ''}</Animated.Text>
        </Animated.View>
        <ProgressBar
          value={state.heroHp}
          max={hp}
          caption={`${state.heroHp} / ${hp}`}
          color={colors.leaf}
          accessibilityLabel="Your hero's health"
        />
      </Card>

      {!over ? (
        <View style={styles.actions}>
          {(['strike', 'skill', 'companion'] as const).map((a) => {
            const allowed = actions.includes(a);
            const ui = ACTION_UI[a];
            const hint =
              a === 'skill' && !allowed
                ? `Skill is charging (${state.skillCooldown})`
                : a === 'companion' && !allowed
                  ? 'Your pet helper is resting'
                  : undefined;
            if (a === 'companion' && active.hero.petStage === 0) return null;
            return (
              <BigButton
                key={a}
                label={allowed ? ui.label : `${ui.label} ⏳`}
                icon={ui.icon}
                tone={ui.tone}
                size="kid"
                accessibilityHint={hint}
                disabled={!allowed || animating}
                onPress={() => act(a)}
              />
            );
          })}
        </View>
      ) : (
        <Card style={styles.center}>
          <Title kid>{won ? '🏆 Victory!' : '💨 It ran away!'}</Title>
          <Text style={styles.reward}>
            +{rewards.xp} XP   +{rewards.gold} 🪙{rewards.shards > 0 ? `   +${rewards.shards} 💠` : ''}
          </Text>
          {drop ? (
            <View accessible accessibilityLabel={`You found a ${TIER_NAMES[drop.tier]} ${gearName(drop.slot, drop.tier)}`}>
              <GearIcon slot={drop.slot} tier={drop.tier} size={120} />
              <Text style={[styles.reward, { color: TIER_COLOR[drop.tier] }]}>
                🎁 {gearName(drop.slot, drop.tier)} ({TIER_NAMES[drop.tier]})
              </Text>
            </View>
          ) : null}
          <Text style={styles.note}>{won ? 'Amazing work, hero!' : 'Good try! Every battle makes you stronger.'}</Text>
          {finish.status === 'sending' ? <Text style={styles.note}>Saving your treasure...</Text> : null}
          {finish.status === 'error' ? (
            <>
              <Notice tone="warn">{finish.message}</Notice>
              <BigButton label="Try saving again" icon="🔁" tone="royal" onPress={() => sendFinish().catch(() => undefined)} />
            </>
          ) : null}
          <BigButton
            label="Back to the map"
            icon="🗺️"
            tone="gold"
            size="kid"
            disabled={finish.status === 'sending'}
            onPress={() => {
              useBattleStore.getState().setActive(null);
              router.back();
            }}
            style={{ alignSelf: 'stretch' }}
          />
        </Card>
      )}
    </Scene>
  );
}

/** Battle: startBattle (already called) -> local engine for instant feedback -> finishBattle with the action list. */
export default function BattleScreen() {
  const active = useBattleStore((s) => s.active);
  if (!active) {
    return (
      <Scene variant="kid">
        <Notice>No battle right now.</Notice>
        <BigButton label="Back to the map" icon="🗺️" tone="gold" size="kid" onPress={() => router.back()} />
      </Scene>
    );
  }
  return <Battle key={active.battleId} active={active} />;
}

const styles = StyleSheet.create({
  side: { gap: space.sm },
  center: { alignItems: 'center' },
  monster: { fontSize: 96 },
  portrait: { width: 168, height: 168, borderRadius: 84, borderWidth: 4, borderColor: colors.gold },
  name: { fontSize: font.title, fontWeight: '900', color: colors.ink, textAlign: 'center' },
  float: {
    position: 'absolute',
    top: 0,
    fontSize: font.title,
    fontWeight: '900',
    color: colors.berry,
    backgroundColor: 'transparent',
  },
  actions: { gap: space.md },
  reward: { fontSize: font.title, fontWeight: '900', color: colors.royalDark },
  note: { fontSize: font.large, fontWeight: '700', color: colors.ink, textAlign: 'center' },
});
