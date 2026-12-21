import {
  TIER_NAMES,
  applyAction,
  availableActions,
  battleDrop,
  battleRewards,
  createBattle,
  gearName,
  type BattleAction,
  type BattleState,
} from '@chore-legends/engine';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ImageBackground, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { BigButton } from '@/components/BigButton';
import { GearIcon } from '@/components/GearIcon';
import { HeroAvatar } from '@/components/HeroAvatar';
import { ProgressBar } from '@/components/ProgressBar';
import { Scene } from '@/components/Scene';
import { BossBanner, Burst, DamagePop, LootReveal, Shake } from '@/components/battle/Effects';
import { Fighter, type FighterEnding } from '@/components/battle/Fighter';
import { Card, Notice, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { heroSprite, islandOfMonster, monsterSprite } from '@/lib/battleArt';
import { MONSTER_FX, VICTORY_FX, battleTiming, moveFx, type MoveFx } from '@/lib/battleFx';
import { useBattleStore, type ActiveBattle } from '@/lib/battleStore';
import { recordError } from '@/lib/crash';
import { kidFriendlyError } from '@/lib/errors';
import { TIER_COLOR } from '@/lib/heroArt';
import { usePlayers } from '@/lib/hooks';
import { ISLAND_IMAGES } from '@/lib/mapArt';
import { monsterPortrait } from '@/lib/monsterPortrait';
import { playSfx, releaseBattleSounds, warmBattleSounds } from '@/lib/sound';
import { readAloud } from '@/lib/speech';
import { colors, font, fonts, radius, space } from '@/theme/theme';

const ACTION_UI: Record<BattleAction, { label: string; icon: string; tone: 'gold' | 'royal' | 'leaf' }> = {
  strike: { label: 'Strike', icon: '⚔️', tone: 'gold' },
  skill: { label: 'Skill', icon: '✨', tone: 'royal' },
  companion: { label: 'Companion', icon: '🐾', tone: 'leaf' },
};

type Target = 'hero' | 'monster';
interface FxItem {
  readonly key: number;
  readonly target: Target;
  readonly fx: MoveFx;
}
interface PopItem {
  readonly key: number;
  readonly target: Target;
  readonly value: number;
  readonly crit: boolean;
}

type FinishState = { status: 'idle' } | { status: 'sending' } | { status: 'done' } | { status: 'error'; message: string };

const STAGE_HEIGHT = 420;

function Battle({ active }: { active: ActiveBattle }) {
  const kids = usePlayers();
  const kid = kids.data.find((k) => k.id === active.memberId) ?? null;
  const reduceMotion = useReducedMotion();
  const timing = battleTiming(reduceMotion);
  const initial = useMemo(() => createBattle({ seed: active.seed, hero: active.hero, monster: active.monster }), [active]);

  // `state` is the engine's truth; the bars show `shown` so a hit lands when its animation does.
  const [state, setState] = useState<BattleState>(initial);
  const [shown, setShown] = useState({ heroHp: initial.heroHp, monsterHp: initial.monsterHp });
  const actionsRef = useRef<BattleAction[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const seq = useRef(0);
  const [animating, setAnimating] = useState(false);
  const [ticks, setTicks] = useState({ heroAtk: 0, heroHit: 0, monAtk: 0, monHit: 0, shake: 0 });
  const [crits, setCrits] = useState({ hero: false, monster: false });
  const [fx, setFx] = useState<FxItem[]>([]);
  const [pops, setPops] = useState<PopItem[]>([]);
  const [monsterEnding, setMonsterEnding] = useState<FighterEnding>('none');
  const [resultReady, setResultReady] = useState(false);
  const [finish, setFinish] = useState<FinishState>({ status: 'idle' });

  const over = state.status !== 'open';
  const won = state.status === 'won';
  const rewards = battleRewards(active.monster, won);
  // Same seed-based drop the server records, so it can show right away.
  const drop = over ? battleDrop(active.seed, active.monster, won) : null;

  const islandId = active.islandId ?? islandOfMonster(active.monster.id);
  const backdrop = islandId ? ISLAND_IMAGES[islandId] : undefined;
  const monsterSize = active.monster.boss ? 200 : active.monster.miniBoss ? 185 : 170;
  const banner = active.monster.boss ? 'BOSS BATTLE' : active.monster.miniBoss ? 'MINI-BOSS' : null;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    warmBattleSounds();
    if (banner) playSfx('boss');
    return releaseBattleSounds;
    // Once per battle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const later = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  };
  const addFx = (target: Target, f: MoveFx) => setFx((list) => [...list.slice(-4), { key: ++seq.current, target, fx: f }]);
  const addPop = (target: Target, value: number, crit: boolean) =>
    setPops((list) => [...list.slice(-3), { key: ++seq.current, target, value, crit }]);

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

  // Save as soon as the engine says the battle is over; the result card waits for the ending animation.
  useEffect(() => {
    if (!over || finish.status !== 'idle') return;
    sendFinish().catch(() => undefined);
  }, [over, finish.status, sendFinish]);

  useEffect(() => {
    if (!resultReady) return;
    playSfx(won ? 'victory' : 'fled');
    if (drop) later(900, () => playSfx('coin'));
    readAloud(
      won
        ? `Victory! You beat ${active.monster.name}!${drop ? ` You found a ${TIER_NAMES[drop.tier]} ${gearName(drop.slot, drop.tier)}!` : ''}`
        : `${active.monster.name} ran away this time. You still found ${rewards.gold} gold!`,
    );
    // Read once, when the result appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultReady]);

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
    const heroClass = kid?.heroClass ?? 'knight';
    setState(next);
    setAnimating(true);

    // 1. The hero dashes in and the move lands.
    setTicks((t) => ({ ...t, heroAtk: t.heroAtk + 1 }));
    playSfx(action === 'companion' ? 'pet' : 'swish');
    Haptics.selectionAsync().catch(() => undefined);
    later(timing.impactAtMs, () => {
      const crit = heroEntry?.crit ?? false;
      setCrits((c) => ({ ...c, monster: crit }));
      setTicks((t) => ({ ...t, monHit: t.monHit + 1, shake: crit ? t.shake + 1 : t.shake }));
      addFx('monster', moveFx(action, heroClass));
      if (heroEntry) addPop('monster', heroEntry.damage, crit);
      setShown((s) => ({ ...s, monsterHp: next.monsterHp }));
      if (heroEntry && heroEntry.damage > 0) playSfx(crit ? 'crit' : 'hit');
      Haptics.impactAsync(crit ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    });

    // 2a. Beaten: the monster poofs into stars, then the result.
    if (next.status === 'won') {
      later(timing.impactAtMs + 320, () => {
        setMonsterEnding('defeated');
        addFx('monster', VICTORY_FX);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      });
      later(timing.impactAtMs + 320 + timing.resultAtMs, () => {
        setResultReady(true);
        setAnimating(false);
      });
      return;
    }
    if (!monsterEntry) {
      later(timing.impactAtMs + 250, () => setAnimating(false));
      return;
    }

    // 2b. The monster answers.
    later(timing.monsterTurnAtMs, () => {
      setTicks((t) => ({ ...t, monAtk: t.monAtk + 1 }));
      playSfx('monster');
    });
    later(timing.monsterTurnAtMs + timing.impactAtMs, () => {
      setCrits((c) => ({ ...c, hero: monsterEntry.crit }));
      setTicks((t) => ({ ...t, heroHit: t.heroHit + 1 }));
      addFx('hero', MONSTER_FX);
      addPop('hero', monsterEntry.damage, monsterEntry.crit);
      setShown((s) => ({ ...s, heroHp: next.heroHp }));
      if (monsterEntry.damage > 0) playSfx('hurt');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    });
    const after = timing.monsterTurnAtMs + timing.impactAtMs;
    if (next.status === 'lost') {
      // Kid-friendly loss: the monster hops away rather than the hero falling.
      later(after + 320, () => setMonsterEnding('fled'));
      later(after + 320 + timing.resultAtMs, () => {
        setResultReady(true);
        setAnimating(false);
      });
    } else {
      later(after + 250, () => setAnimating(false));
    }
  };

  const actions = availableActions(state);
  const heroMax = state.heroStats.maxHp;
  const sprite = monsterSprite(active.monster.id);
  const portrait = monsterPortrait(active.monster.id);
  const hSprite = kid ? heroSprite(kid.heroClass, kid.gender, active.hero.level, kid.role === 'parent') : undefined;

  const overlay = (target: Target) => (
    <>
      {fx
        .filter((f) => f.target === target)
        .map((f) => (
          <Burst key={f.key} fx={f.fx} timing={timing} />
        ))}
      {pops
        .filter((p) => p.target === target)
        .map((p) => (
          <DamagePop key={p.key} value={p.value} crit={p.crit} tone={target === 'monster' ? 'hit' : 'hurt'} timing={timing} />
        ))}
    </>
  );

  const stageInner = (
    <>
      <View style={styles.vignette} pointerEvents="none" />
      <View style={[styles.plate, styles.monsterPlate]}>
        <Text style={styles.plateName} numberOfLines={1}>
          {state.monster.boss ? '👑 ' : ''}
          {state.monster.name}
        </Text>
        <ProgressBar
          value={shown.monsterHp}
          max={state.monster.maxHp}
          caption={`${shown.monsterHp} / ${state.monster.maxHp}`}
          color={colors.berry}
          height={16}
          accessibilityLabel={`${state.monster.name} health`}
        />
      </View>
      <View style={[styles.zone, styles.monsterZone]}>
        <Fighter
          side="monster"
          size={monsterSize}
          sprite={sprite}
          portrait={portrait}
          emoji={active.monster.emoji}
          attackTick={ticks.monAtk}
          hitTick={ticks.monHit}
          crit={crits.monster}
          ending={monsterEnding}
          timing={timing}
          accessibilityLabel={active.monster.name}
        />
        {overlay('monster')}
      </View>
      <View style={[styles.zone, styles.heroZone]}>
        <Fighter
          side="hero"
          size={150}
          sprite={hSprite}
          fallback={kid ? <HeroAvatar heroClass={kid.heroClass} gender={kid.gender} grownUp={kid.role === 'parent'} level={active.hero.level} size={116} /> : undefined}
          emoji="🛡️"
          attackTick={ticks.heroAtk}
          hitTick={ticks.heroHit}
          crit={crits.hero}
          ending="none"
          timing={timing}
          accessibilityLabel="Your hero"
        />
        {overlay('hero')}
      </View>
      <View style={[styles.plate, styles.heroPlate]}>
        <Text style={styles.plateName}>Your hero</Text>
        <ProgressBar
          value={shown.heroHp}
          max={heroMax}
          caption={`${shown.heroHp} / ${heroMax}`}
          color={colors.leaf}
          height={16}
          accessibilityLabel="Your hero's health"
        />
      </View>
      {banner ? <BossBanner title={banner} name={active.monster.name} timing={timing} /> : null}
    </>
  );

  return (
    <Scene variant="kid" scroll>
      <Shake tick={ticks.shake} px={timing.shakePx}>
        {backdrop ? (
          <ImageBackground source={backdrop} resizeMode="cover" blurRadius={2} style={styles.stage} imageStyle={styles.stageImage}>
            {stageInner}
          </ImageBackground>
        ) : (
          <View style={[styles.stage, styles.stagePlain]}>{stageInner}</View>
        )}
      </Shake>

      {!resultReady ? (
        <View style={styles.actions}>
          {(['strike', 'skill', 'companion'] as const).map((a) => {
            const allowed = actions.includes(a) && !over;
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
            <View style={styles.center} accessible accessibilityLabel={`You found a ${TIER_NAMES[drop.tier]} ${gearName(drop.slot, drop.tier)}`}>
              <LootReveal color={TIER_COLOR[drop.tier]}>
                <GearIcon slot={drop.slot} tier={drop.tier} size={120} />
              </LootReveal>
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
  stage: {
    height: STAGE_HEIGHT,
    borderRadius: radius.xl,
    borderWidth: 4,
    borderColor: colors.parchmentEdge,
    overflow: 'hidden',
  },
  stageImage: { borderRadius: radius.xl - 4 },
  stagePlain: { backgroundColor: colors.sky },
  vignette: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(20, 16, 40, 0.18)',
  },
  zone: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  monsterZone: { right: 6, top: 70 },
  heroZone: { left: 6, bottom: 14 },
  plate: {
    position: 'absolute',
    width: '50%',
    gap: 4,
    padding: space.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255, 244, 214, 0.92)',
    borderWidth: 2,
    borderColor: colors.parchmentEdge,
  },
  monsterPlate: { left: 10, top: 10 },
  heroPlate: { right: 10, bottom: 12 },
  plateName: { fontSize: font.large, fontFamily: fonts.black, color: colors.ink },
  center: { alignItems: 'center' },
  actions: { gap: space.md },
  reward: { fontSize: font.title, fontFamily: fonts.black, color: colors.royalDark },
  note: { fontSize: font.large, fontFamily: fonts.bold, color: colors.ink, textAlign: 'center' },
});
