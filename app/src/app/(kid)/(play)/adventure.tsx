import {
  STORY,
  checkBattleStart,
  sailState,
  seaNumber,
  stopFight,
  trailStates,
  trunkIslands,
  type MapProgress,
  type PathState,
  type StoryIsland,
  type StoryStop,
} from "@chore-legends/engine";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Image,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { BigButton } from "@/components/BigButton";
import { KidScreen } from "@/components/KidScreen";
import { ProgressBar } from "@/components/ProgressBar";
import { ReadAloudButton } from "@/components/ReadAloudButton";
import { Card, Notice, Title } from "@/components/ui";
import { api } from "@/lib/api";
import { useBattleStore } from "@/lib/battleStore";
import { recordError } from "@/lib/crash";
import { kidFriendlyError } from "@/lib/errors";
import { isChapterUnlocked } from "@/lib/freeTier";
import { useAppConfig, useMap, usePremium, useToday } from "@/lib/hooks";
import {
  BOSS_IMAGES,
  ISLAND_IMAGES,
  SEA_CHART_IMAGE,
  SHIP_IMAGE,
} from "@/lib/mapArt";
import type { Hero, Member } from "@/lib/models";
import { colors, font, radius, shadow, space } from "@/theme/theme";

const ISLANDS = trunkIslands(STORY);
const SEA_OF = new Map(STORY.seas.map((s) => [s.id, s] as const));

/** Each sea's colours until the island paintings exist. */
const SEA_TINT: Readonly<Record<string, { bg: string; edge: string }>> = {
  "hearth-sea": { bg: "#FFF1D2", edge: "#C9A25E" },
  "sunscorch-sea": { bg: "#FFE2B8", edge: "#D9822B" },
  "frostbite-sea": { bg: "#E3F3FF", edge: "#6FA8D6" },
  "murkwater-sea": { bg: "#DCEFD9", edge: "#5B8C5A" },
  "stormcrown-sea": { bg: "#E7DEFA", edge: "#7B5FC0" },
};
const tintOf = (isl: StoryIsland) =>
  SEA_TINT[isl.sea] ?? { bg: colors.parchment, edge: colors.parchmentEdge };

function stopIcon(isl: StoryIsland, stop: StoryStop): string {
  if (stop.kind === "arrive") return "🏖️";
  if (stop.kind === "farewell") return "⛵";
  if (stop.emoji) return stop.emoji;
  return stopFight(STORY, isl.id, stop.id)?.emoji ?? "⚔️";
}

/** A stop's face: the boss portrait when there is one, else its emoji. */
function StopFace({
  island,
  stop,
  size,
}: {
  island: StoryIsland;
  stop: StoryStop;
  size: number;
}) {
  const portrait = stop.kind === "boss" ? BOSS_IMAGES[island.id] : undefined;
  if (portrait) {
    return (
      <Image
        source={portrait}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 3,
          borderColor: colors.gold,
        }}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <Text style={{ fontSize: Math.round(size * 0.72) }}>
      {stopIcon(island, stop)}
    </Text>
  );
}

function stopLabel(
  stop: StoryStop,
  index: number,
  stops: readonly StoryStop[],
): string {
  if (stop.kind === "level")
    return `Level ${stops.slice(0, index + 1).filter((s) => s.kind === "level").length}`;
  if (stop.kind === "mini-boss") return "Mini boss";
  if (stop.kind === "boss") return "👑 Boss";
  if (stop.kind === "arrive") return "Beach";
  return "Dock";
}

const STATE_BADGE: Readonly<Record<PathState, string>> = {
  cleared: "✅",
  current: "⭐",
  bonus: "✨ Bonus",
  locked: "🔒",
};

/** The island's trail from the beach to the dock: one stop per story card. */
function Trail({
  island,
  states,
  open,
  onOpen,
}: {
  island: StoryIsland;
  states: readonly PathState[];
  open: string | null;
  onOpen: (stopId: string) => void;
}) {
  const tint = tintOf(island);
  const painting = ISLAND_IMAGES[island.id];
  // Drawn from the dock at the top down to the beach at the bottom, like the painting.
  const order = island.stops.map((stop, i) => ({ stop, i })).reverse();
  const stops = order.map(({ stop, i }, row) => {
    const state = states.at(i) ?? "locked";
    const locked = state === "locked";
    const label = stopLabel(stop, i, island.stops);
    return (
      <View
        key={stop.id}
        style={[
          styles.stopWrap,
          { alignItems: i % 2 === 0 ? "flex-start" : "flex-end" },
        ]}
      >
        {row > 0 ? (
          <View
            style={[
              styles.path,
              { borderColor: painting ? colors.white : tint.edge },
            ]}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            locked
              ? `${label}: not open yet`
              : `${label}: ${stop.name}${state === "cleared" ? ", done" : ""}`
          }
          accessibilityState={{ disabled: locked, selected: open === stop.id }}
          disabled={locked}
          onPress={() => onOpen(stop.id)}
          style={({ pressed }) => [
            styles.stop,
            state === "current" && styles.stopCurrent,
            stop.kind === "boss" && styles.stopBoss,
            open === stop.id && styles.stopOpen,
            locked && styles.stopLocked,
            pressed && { opacity: 0.85 },
          ]}
        >
          {locked ? (
            <Text style={styles.stopIcon}>🔒</Text>
          ) : (
            <StopFace island={island} stop={stop} size={48} />
          )}
          <View style={styles.stopText}>
            <Text style={styles.stopKind}>{label}</Text>
            <Text style={styles.stopName} numberOfLines={2}>
              {locked ? "???" : stop.name}
            </Text>
          </View>
          {!locked ? (
            <Text style={styles.badge}>{STATE_BADGE[state]}</Text>
          ) : null}
        </Pressable>
      </View>
    );
  });
  if (painting) {
    return (
      <ImageBackground
        source={painting}
        resizeMode="cover"
        style={[styles.trail, shadow, { borderColor: tint.edge }]}
        imageStyle={styles.trailImage}
      >
        {stops}
      </ImageBackground>
    );
  }
  return (
    <View
      style={[
        styles.trail,
        shadow,
        { backgroundColor: tint.bg, borderColor: tint.edge },
      ]}
    >
      {stops}
    </View>
  );
}

function SailMeter({ map, kid }: { map: MapProgress; kid: Member }) {
  const sail = sailState(STORY, map, kid.ageBand);
  if (!sail.filling || !sail.next) return null;
  return (
    <Card style={styles.center}>
      <Image
        source={SHIP_IMAGE}
        style={styles.ship}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      <Text style={styles.sailTitle}>
        The Clean Sweep is ready at the dock!
      </Text>
      <ProgressBar
        value={sail.wind}
        max={sail.size}
        caption={`${sail.wind} / ${sail.size}`}
        accessibilityLabel="Sail wind"
      />
      <Text style={styles.note}>
        {sail.ready
          ? `The sail is full! Tap the dock to sail to ${sail.next.name}.`
          : `Every job you do fills the sail. ${sail.size - sail.wind} more to go!`}
      </Text>
    </Card>
  );
}

/** The story card for a stop, with what the kid can do there. */
function StopCard({
  kid,
  hero,
  island,
  stop,
  state,
  map,
  onSailed,
  onClose,
}: {
  kid: Member;
  hero: Hero | null;
  island: StoryIsland;
  stop: StoryStop;
  state: PathState;
  map: MapProgress;
  onSailed: (islandId: string) => void;
  onClose: () => void;
}) {
  const { dayId } = useToday();
  const premium = usePremium();
  const config = useAppConfig();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fight = stopFight(STORY, island.id, stop.id);
  const patrol = hero ? checkBattleStart(hero, dayId, true) : null;
  const courage = hero ? checkBattleStart(hero, dayId, false) : null;
  const here = map.island === island.id;
  const sail = sailState(STORY, map, kid.ageBand);
  const nextSea = sail.next ? seaNumber(STORY, sail.next.id) : 0;
  const nextSeaOut = nextSea <= config.currentChapter;
  const nextSeaOpen = nextSeaOut && isChapterUnlocked(nextSea, premium);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e: unknown) {
      recordError(e, `kid.map.${key}`);
      setError(kidFriendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const battle = (usePatrol: boolean) =>
    run(usePatrol ? "patrol" : "courage", async () => {
      const out = await api.startBattle({
        memberId: kid.id,
        island: island.id,
        stop: stop.id,
        patrol: usePatrol,
      });
      useBattleStore
        .getState()
        .setActive({
          battleId: out.battleId,
          memberId: kid.id,
          seed: out.seed,
          monster: fight ?? out.monster,
          hero: out.hero,
        });
      onClose();
      router.push("/battle");
    });

  const read = () =>
    run("read", async () => {
      await api.mapAction({
        memberId: kid.id,
        action: "read",
        island: island.id,
        stop: stop.id,
      });
      onClose();
    });

  const setSail = () =>
    run("sail", async () => {
      const out = await api.mapAction({ memberId: kid.id, action: "sail" });
      onSailed(out.map.island);
    });

  return (
    <Card
      style={[
        styles.center,
        { borderColor: tintOf(island).edge, borderWidth: 3 },
      ]}
    >
      <StopFace
        island={island}
        stop={stop}
        size={stop.kind === "boss" ? 160 : 100}
      />
      <Title kid>{stop.name}</Title>
      <View style={styles.cardRow}>
        <Text style={styles.cardText}>{stop.card}</Text>
        <ReadAloudButton
          text={stop.card}
          accessibilityLabel="Read the story out loud"
          size={56}
        />
      </View>
      {error ? <Notice tone="warn">{error}</Notice> : null}

      {stop.kind === "arrive" && state !== "cleared" ? (
        <BigButton
          label="Let's go!"
          icon="🏖️"
          tone="leaf"
          size="kid"
          busy={busy === "read"}
          disabled={busy !== null}
          onPress={read}
          style={styles.stretch}
        />
      ) : null}

      {fight ? (
        <>
          {state === "cleared" ? (
            <Text style={styles.note}>
              You beat this one! Battle again for more gold and treasure.
            </Text>
          ) : null}
          {state === "bonus" ? (
            <Text style={styles.note}>✨ A new bonus level appeared here!</Text>
          ) : null}
          {patrol?.ok ? (
            <BigButton
              label="Free Patrol battle"
              icon="🛡️"
              size="kid"
              tone="leaf"
              busy={busy === "patrol"}
              disabled={busy !== null}
              onPress={() => battle(true)}
              style={styles.stretch}
            />
          ) : null}
          {courage?.ok ? (
            <BigButton
              label="Battle! (1 🔥 Courage)"
              accessibilityLabel="Battle using 1 Courage"
              icon="⚔️"
              size="kid"
              tone="gold"
              busy={busy === "courage"}
              disabled={busy !== null}
              onPress={() => battle(false)}
              style={styles.stretch}
            />
          ) : null}
          {!patrol?.ok && !courage?.ok ? (
            <Text style={styles.note}>
              Your hero needs Courage. Finish a quest to earn some! 🔥
            </Text>
          ) : null}
        </>
      ) : null}

      {stop.kind === "farewell" && here ? (
        sail.ready && nextSeaOpen ? (
          <BigButton
            label={`Set sail to ${sail.next?.name ?? "the next island"}!`}
            icon="⛵"
            tone="royal"
            size="kid"
            busy={busy === "sail"}
            disabled={busy !== null}
            onPress={setSail}
            style={styles.stretch}
          />
        ) : sail.ready && !nextSeaOut ? (
          <Text style={styles.note}>
            The next sea is coming soon! Keep training your hero.
          </Text>
        ) : sail.ready ? (
          <Text style={styles.note}>
            The next sea opens with the Family Pass. Ask a grown-up!
          </Text>
        ) : sail.next ? (
          <Text style={styles.note}>
            Fill the sail by doing jobs: {sail.wind} of {sail.size}.
          </Text>
        ) : (
          <Text style={styles.note}>
            You reached the end of the map. New adventures are coming!
          </Text>
        )
      ) : null}

      <BigButton
        label="Back to the trail"
        tone="parchment"
        onPress={onClose}
        style={styles.stretch}
      />
    </Card>
  );
}

/** The sea chart: every sea and island, with where the ship is. */
function SeaChart({
  map,
  viewing,
  onPick,
}: {
  map: MapProgress;
  viewing: string;
  onPick: (islandId: string) => void;
}) {
  const premium = usePremium();
  const config = useAppConfig();
  const shipAt = ISLANDS.findIndex((i) => i.id === map.island);
  return (
    <View style={{ gap: space.md }}>
      <Image
        source={SEA_CHART_IMAGE}
        style={styles.chart}
        resizeMode="cover"
        accessibilityLabel="A painted map of the five seas"
      />
      {STORY.arcs
        .flatMap((a) => a.seas)
        .map((seaId, seaIdx) => {
          const sea = SEA_OF.get(seaId);
          if (!sea) return null;
          const seaNo = seaIdx + 1;
          const note =
            seaNo > config.currentChapter
              ? "Coming soon"
              : !isChapterUnlocked(seaNo, premium)
                ? "Family Pass"
                : null;
          const tint = SEA_TINT[seaId] ?? {
            bg: colors.parchment,
            edge: colors.parchmentEdge,
          };
          return (
            <View
              key={seaId}
              style={[
                styles.sea,
                { backgroundColor: tint.bg, borderColor: tint.edge },
              ]}
            >
              <Text style={styles.seaName}>
                {sea.name}
                {note ? `  ·  ${note}` : ""}
              </Text>
              <View style={styles.seaIslands}>
                {sea.islands.map((id) => {
                  const idx = ISLANDS.findIndex((i) => i.id === id);
                  const isl = ISLANDS.at(idx);
                  if (!isl) return null;
                  const reachable = idx <= shipAt;
                  const icon =
                    idx < shipAt ? "✅" : idx === shipAt ? "⛵" : "🔒";
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="button"
                      accessibilityLabel={
                        reachable
                          ? `${isl.name}${idx === shipAt ? ", your ship is here" : ""}`
                          : `${isl.name}, not reached yet`
                      }
                      disabled={!reachable}
                      onPress={() => onPick(id)}
                      style={[
                        styles.islandChip,
                        viewing === id && styles.islandChipOn,
                        !reachable && styles.stopLocked,
                      ]}
                    >
                      <Text style={styles.islandChipIcon}>{icon}</Text>
                      <Text style={styles.islandChipName} numberOfLines={2}>
                        {reachable ? isl.name : "???"}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}
    </View>
  );
}

function AdventurePage({ kid, hero }: { kid: Member; hero: Hero | null }) {
  const map = useMap(kid.id);
  const [viewing, setViewing] = useState(map.island);
  const [chart, setChart] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  // Follow the ship when it moves (sailing, or another device).
  useEffect(() => {
    setViewing(map.island);
  }, [map.island]);

  const island = ISLANDS.find((i) => i.id === viewing) ?? ISLANDS[0];
  const cleared = useMemo(() => new Set(map.cleared), [map.cleared]);
  if (!island) return null;
  const states = trailStates(island, cleared);
  const sea = SEA_OF.get(island.sea);
  const firstOfSea = sea?.islands[0] === island.id;
  const openIdx = island.stops.findIndex((s) => s.id === open);
  const openStop = island.stops.at(openIdx);

  return (
    <>
      <View style={styles.headRow}>
        <Title kid>{chart ? "Sea Chart" : island.name}</Title>
        <BigButton
          label={chart ? "Back to the island" : "Sea chart"}
          icon="🗺️"
          tone="parchment"
          onPress={() => setChart((c) => !c)}
        />
      </View>
      {chart ? (
        <SeaChart
          map={map}
          viewing={island.id}
          onPick={(id) => {
            setViewing(id);
            setOpen(null);
            setChart(false);
          }}
        />
      ) : (
        <>
          <Card>
            <Text style={styles.seaLabel}>{sea?.name}</Text>
            <View style={styles.cardRow}>
              <Text style={styles.cardText}>{island.branch}</Text>
              <ReadAloudButton
                text={`${island.name}. ${island.branch}`}
                accessibilityLabel="Read about this island"
                size={52}
              />
            </View>
          </Card>
          {firstOfSea && sea && !cleared.has(`${island.id}:arrive`) ? (
            <Card style={{ backgroundColor: tintOf(island).bg }}>
              <View style={styles.cardRow}>
                <Text style={styles.cardText}>{sea.opening}</Text>
                <ReadAloudButton
                  text={sea.opening}
                  accessibilityLabel="Read the sea story out loud"
                  size={52}
                />
              </View>
            </Card>
          ) : null}
          {map.island === island.id ? <SailMeter map={map} kid={kid} /> : null}
          {openStop ? (
            <StopCard
              kid={kid}
              hero={hero}
              island={island}
              stop={openStop}
              state={states.at(openIdx) ?? "locked"}
              map={map}
              onClose={() => setOpen(null)}
              onSailed={(id) => {
                setViewing(id);
                setOpen("arrive");
              }}
            />
          ) : null}
          <Trail island={island} states={states} open={open} onOpen={setOpen} />
        </>
      )}
    </>
  );
}

/** Adventure: the island map. Climb each island's trail, beat its boss, fill the sail, sail on. */
export default function Adventure() {
  return (
    <KidScreen>
      {(kid, hero) => <AdventurePage kid={kid} hero={hero} />}
    </KidScreen>
  );
}

const styles = StyleSheet.create({
  headRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    flexWrap: "wrap",
  },
  seaLabel: {
    fontSize: font.small,
    fontWeight: "900",
    color: colors.royalDark,
    textAlign: "center",
    marginBottom: space.xs,
  },
  cardRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  cardText: {
    flex: 1,
    fontSize: font.large,
    color: colors.ink,
    fontWeight: "600",
  },
  ship: { width: 96, height: 120 },
  chart: {
    width: "100%",
    aspectRatio: 2 / 3,
    borderRadius: radius.xl,
    borderWidth: 4,
    borderColor: colors.parchmentEdge,
  },
  trailImage: { borderRadius: radius.xl - 4 },
  center: { alignItems: "center", gap: space.md },
  stretch: { alignSelf: "stretch" },
  note: {
    fontSize: font.body,
    color: colors.inkSoft,
    textAlign: "center",
    fontWeight: "600",
  },
  sailTitle: {
    fontSize: font.large,
    fontWeight: "900",
    color: colors.royalDark,
    textAlign: "center",
  },
  trail: {
    borderRadius: radius.xl,
    borderWidth: 4,
    padding: space.lg,
    overflow: "hidden",
  },
  stopWrap: { width: "100%" },
  path: {
    height: 22,
    borderLeftWidth: 4,
    borderStyle: "dashed",
    alignSelf: "center",
  },
  stop: {
    width: "74%",
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    borderRadius: radius.lg,
    backgroundColor: "rgba(255, 244, 214, 0.92)",
    borderWidth: 3,
    borderColor: colors.parchmentEdge,
    padding: space.md,
  },
  stopCurrent: { borderColor: colors.gold, backgroundColor: colors.goldLight },
  stopBoss: { borderWidth: 4 },
  stopOpen: { borderColor: colors.royal },
  stopLocked: {
    opacity: 0.55,
    backgroundColor: colors.fog,
    borderColor: colors.fogDark,
  },
  stopIcon: { fontSize: 36 },
  stopText: { flex: 1 },
  stopKind: {
    fontSize: font.small,
    fontWeight: "900",
    color: colors.royalDark,
  },
  stopName: { fontSize: font.body, fontWeight: "800", color: colors.ink },
  badge: { fontSize: font.small, fontWeight: "800" },
  sea: {
    borderRadius: radius.lg,
    borderWidth: 3,
    padding: space.md,
    gap: space.sm,
  },
  seaName: { fontSize: font.large, fontWeight: "900", color: colors.ink },
  seaIslands: { flexDirection: "row", gap: space.sm, flexWrap: "wrap" },
  islandChip: {
    flexGrow: 1,
    flexBasis: "30%",
    minHeight: 72,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 3,
    borderColor: colors.parchmentEdge,
    backgroundColor: colors.parchment,
    padding: space.sm,
  },
  islandChipOn: { borderColor: colors.royal },
  islandChipIcon: { fontSize: 26 },
  islandChipName: {
    fontSize: font.small,
    fontWeight: "800",
    color: colors.ink,
    textAlign: "center",
  },
});
