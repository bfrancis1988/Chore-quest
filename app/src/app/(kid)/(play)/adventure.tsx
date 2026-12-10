import { CHAPTERS, checkBattleStart, type Chapter, type MonsterDef } from '@chore-legends/engine';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BigButton } from '@/components/BigButton';
import { IconCard } from '@/components/IconCard';
import { KidScreen } from '@/components/KidScreen';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Card, Fog, Notice, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { useBattleStore } from '@/lib/battleStore';
import { recordError } from '@/lib/crash';
import { kidFriendlyError } from '@/lib/errors';
import { isChapterUnlocked } from '@/lib/freeTier';
import { usePremium, useToday } from '@/lib/hooks';
import type { Hero, Member } from '@/lib/models';
import { colors, font, radius, shadow, space } from '@/theme/theme';

const CHAPTER_ICON = ['🌲', '❄️', '🫧', '☁️', '🧦'] as const;

/** Parchment map: chapters as regions along a dotted trail. Locked ones are fogged, with no price. */
function ParchmentMap({ premium, open, onOpen }: { premium: boolean; open: number | null; onOpen: (id: number) => void }) {
  return (
    <View style={[styles.map, shadow]}>
      <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 100" preserveAspectRatio="none" pointerEvents="none">
        <Path
          d="M20 8 C 80 12, 80 28, 30 30 S 20 52, 70 50 S 80 72, 30 70 S 20 92, 70 92"
          stroke={colors.parchmentEdge}
          strokeWidth={1.2}
          strokeDasharray="2 2"
          fill="none"
        />
      </Svg>
      {CHAPTERS.map((ch, i) => {
        const unlocked = isChapterUnlocked(ch.id, premium);
        const left = i % 2 === 0;
        return (
          <View key={ch.id} style={[styles.regionWrap, { alignItems: left ? 'flex-start' : 'flex-end' }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={unlocked ? `Chapter ${ch.id}: ${ch.name}` : `Chapter ${ch.id} is not open yet`}
              accessibilityState={{ disabled: !unlocked, expanded: open === ch.id }}
              disabled={!unlocked}
              onPress={() => onOpen(ch.id)}
              style={[styles.region, open === ch.id && styles.regionOpen]}
            >
              <Text style={styles.regionIcon}>{CHAPTER_ICON[i] ?? '🏰'}</Text>
              <Text style={styles.regionTitle}>Chapter {ch.id}</Text>
              <Text style={styles.regionName} numberOfLines={2}>
                {ch.name}
              </Text>
              {!unlocked ? <Fog label="Not open yet" /> : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

function ChapterMonsters({ chapter, kid, hero }: { chapter: Chapter; kid: Member; hero: Hero | null }) {
  const { dayId } = useToday();
  const [chosen, setChosen] = useState<MonsterDef | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patrol = hero ? checkBattleStart(hero, dayId, true) : null;
  const courage = hero ? checkBattleStart(hero, dayId, false) : null;

  const start = async (monster: MonsterDef, usePatrol: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const out = await api.startBattle({ memberId: kid.id, monsterId: monster.id, patrol: usePatrol });
      useBattleStore.getState().setActive({
        battleId: out.battleId,
        memberId: kid.id,
        seed: out.seed,
        // The engine's monster list is the source of truth; fall back to the server copy.
        monster: chapter.monsters.find((m) => m.id === monster.id) ?? out.monster,
        hero: out.hero,
      });
      setChosen(null);
      router.push('/battle');
    } catch (e: unknown) {
      recordError(e, 'kid.startBattle');
      setError(kidFriendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <View style={styles.titleRow}>
        <Title kid>{chapter.name}</Title>
        <ReadAloudButton text={`${chapter.name}. ${chapter.blurb}`} accessibilityLabel="Read the chapter story out loud" size={52} />
      </View>
      <Card>
        <Text style={styles.blurb}>{chapter.blurb}</Text>
        <Text style={styles.small}>Best for level {chapter.recommendedLevel}+</Text>
      </Card>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {chosen ? (
        <Card style={{ alignItems: 'center' }}>
          <Text style={{ fontSize: 72 }}>{chosen.emoji}</Text>
          <Title kid>{chosen.name}</Title>
          {patrol?.ok ? (
            <BigButton
              label="Free Patrol battle"
              icon="🛡️"
              size="kid"
              tone="leaf"
              busy={busy}
              disabled={busy}
              onPress={() => start(chosen, true)}
              style={{ alignSelf: 'stretch' }}
            />
          ) : null}
          {courage?.ok ? (
            <BigButton
              label="Battle! (1 🔥 Courage)"
              accessibilityLabel="Battle using 1 Courage"
              icon="⚔️"
              size="kid"
              tone="gold"
              busy={busy}
              disabled={busy}
              onPress={() => start(chosen, false)}
              style={{ alignSelf: 'stretch' }}
            />
          ) : null}
          {!patrol?.ok && !courage?.ok ? (
            <Text style={styles.blurb}>Your hero needs Courage. Finish a quest to earn some! 🔥</Text>
          ) : null}
          <BigButton label="Back" tone="parchment" onPress={() => setChosen(null)} style={{ alignSelf: 'stretch' }} />
        </Card>
      ) : (
        chapter.monsters.map((m) => (
          <IconCard
            key={m.id}
            icon={m.emoji}
            title={m.name}
            subtitle={m.boss ? '👑 Boss' : undefined}
            accessibilityLabel={`${m.boss ? 'Boss ' : ''}${m.name}. Tap to battle`}
            onPress={() => setChosen(m)}
            tint={m.boss ? colors.goldLight : colors.parchment}
          />
        ))
      )}
    </View>
  );
}

function AdventurePage({ kid, hero }: { kid: Member; hero: Hero | null }) {
  const premium = usePremium();
  const [open, setOpen] = useState<number | null>(1);
  const chapter = CHAPTERS.find((c) => c.id === open && isChapterUnlocked(c.id, premium)) ?? null;
  return (
    <>
      <Title kid>Adventure Map</Title>
      <ParchmentMap premium={premium} open={open} onOpen={setOpen} />
      {chapter ? <ChapterMonsters chapter={chapter} kid={kid} hero={hero} /> : null}
    </>
  );
}

/** Adventure: 5 chapters on a parchment map; pick a monster and battle. */
export default function Adventure() {
  return <KidScreen>{(kid, hero) => <AdventurePage kid={kid} hero={hero} />}</KidScreen>;
}

const styles = StyleSheet.create({
  map: {
    backgroundColor: colors.parchmentDeep,
    borderRadius: radius.xl,
    borderWidth: 4,
    borderColor: colors.parchmentEdge,
    padding: space.lg,
    gap: space.md,
  },
  regionWrap: { width: '100%' },
  region: {
    width: '68%',
    minHeight: 96,
    borderRadius: radius.lg,
    backgroundColor: colors.parchment,
    borderWidth: 3,
    borderColor: colors.leafDark,
    padding: space.md,
    alignItems: 'center',
    overflow: 'hidden',
  },
  regionOpen: { borderColor: colors.gold, backgroundColor: colors.goldLight },
  regionIcon: { fontSize: 34 },
  regionTitle: { fontSize: font.body, fontWeight: '900', color: colors.royalDark },
  regionName: { fontSize: font.body, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, flexWrap: 'wrap' },
  blurb: { fontSize: font.large, color: colors.ink, fontWeight: '600', textAlign: 'center' },
  small: { fontSize: font.small, color: colors.inkSoft, textAlign: 'center' },
});
