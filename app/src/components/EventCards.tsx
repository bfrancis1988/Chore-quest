// Kid-facing event loops: today's daily event, this week's event and the season boxes.
// Bonuses are paid by the server when the chore that finishes a goal is approved.

import type { GoalBar, LoopBonus, LoopCard, LoopStatus } from '@chore-legends/engine';
import { StyleSheet, Text, View } from 'react-native';

import { ProgressBar } from '@/components/ProgressBar';
import { colors, font, fonts, radius, space } from '@/theme/theme';

export function bonusText(b: LoopBonus): string {
  const parts = [`${b.gold} Gold`];
  if (b.shards) parts.push(`${b.shards} Shards`);
  if (b.chest) parts.push(b.chest === 1 ? 'a chest' : `${b.chest} chests`);
  return parts.join(' + ');
}

/** What a kid hears for the event cards (read-aloud). */
export function eventSpeech(status: LoopStatus): string {
  const lines: string[] = [];
  for (const c of [status.daily, status.weekly]) {
    if (!c || c.target === 0) continue;
    lines.push(c.done ? `${c.name} is done! You earned ${bonusText(c.bonus)}.` : `${c.name}: ${c.goalText} to earn ${bonusText(c.bonus)}.`);
  }
  return lines.join(' ');
}

function EventCard({ card, kind, tint }: { card: LoopCard; kind: string; tint: string }) {
  const resting = card.target === 0;
  return (
    <View style={[styles.card, { borderColor: tint }]}>
      <View style={styles.row}>
        <Text style={[styles.kind, { backgroundColor: tint }]}>{kind}</Text>
        <Text style={styles.name} numberOfLines={1}>
          {card.name}
        </Text>
        {card.done ? <Text style={styles.check}>✅</Text> : null}
      </View>
      {resting ? (
        <Text style={styles.goal}>Resting today. Nothing to do for this one!</Text>
      ) : card.done ? (
        <Text style={styles.goal}>{`Done! You earned ${bonusText(card.bonus)}.`}</Text>
      ) : (
        <>
          <Text style={styles.goal}>{card.goalText}</Text>
          <ProgressBar
            value={card.count}
            max={card.target}
            color={tint}
            height={16}
            caption={`${card.count} of ${card.target}  ·  Bonus: ${bonusText(card.bonus)}`}
            accessibilityLabel={`${card.name}: ${card.count} of ${card.target}`}
          />
        </>
      )}
    </View>
  );
}

function SeasonBoxes({ season }: { season: NonNullable<LoopStatus['season']> }) {
  const boxes = Array.from({ length: season.weeks }, (_, i) => i);
  const left = Math.max(0, season.needed - season.weeksDone.length);
  const caption = season.done
    ? 'Season goal done! Your badge is on the trophy shelf.'
    : `Finish ${left} more weekly ${left === 1 ? 'event' : 'events'} this season for a big chest and a badge.`;
  return (
    <View style={styles.season} accessible accessibilityLabel={`Season: ${season.weeksDone.length} of ${season.needed} weekly events done. ${caption}`}>
      <View style={styles.row}>
        <Text style={styles.seasonTitle}>Season</Text>
        <View style={styles.boxes}>
          {boxes.map((i) => {
            const done = season.weeksDone.includes(i);
            const now = i === season.position;
            return (
              <View key={i} style={[styles.box, done && styles.boxDone, now && !done && styles.boxNow]}>
                <Text style={styles.boxText}>{done ? '★' : String(i + 1)}</Text>
              </View>
            );
          })}
        </View>
        <Text style={styles.badges}>{`🏅 ${season.badges}`}</Text>
      </View>
      <Text style={styles.seasonCaption}>{caption}</Text>
    </View>
  );
}

export function EventCards({ status }: { status: LoopStatus }) {
  if (!status.daily && !status.weekly) return null;
  return (
    <View style={styles.wrap}>
      {status.daily ? <EventCard card={status.daily} kind="TODAY" tint={colors.royal} /> : null}
      {status.weekly ? <EventCard card={status.weekly} kind="THIS WEEK" tint={colors.berry} /> : null}
      {status.season ? <SeasonBoxes season={status.season} /> : null}
    </View>
  );
}

/** Trophy shelf for the hero page: season badges and the next title. */
export function TrophyShelf({ status }: { status: LoopStatus | null }) {
  const season = status?.season;
  if (!season) return null;
  const next = season.nextTitle;
  return (
    <View style={styles.season} accessible accessibilityLabel={`Trophy shelf: ${season.badges} season badges`}>
      <Text style={styles.seasonTitle}>Trophy shelf</Text>
      <Text style={styles.shelf}>{season.badges > 0 ? '🏅'.repeat(Math.min(season.badges, 13)) : 'No season badges yet'}</Text>
      {next ? (
        <Text style={styles.seasonCaption}>{`${next.badges - season.badges} more ${next.badges - season.badges === 1 ? 'badge' : 'badges'} to become "${next.title}"`}</Text>
      ) : (
        <Text style={styles.seasonCaption}>Every season title earned. Legend!</Text>
      )}
    </View>
  );
}

/** "Mystery goal" bars: a grown-up's goal shown as progress only, never its words. */
export function MysteryGoals({ bars }: { bars: readonly (GoalBar & { readonly id: string })[] }) {
  if (bars.length === 0) return null;
  return (
    <View style={styles.wrap}>
      {bars.map((b) => {
        const pct = Math.round((Math.min(b.progress, b.target) / Math.max(1, b.target)) * 100);
        return (
          <View key={b.id} style={[styles.card, { borderColor: colors.goldDark }]}>
            <View style={styles.row}>
              <Text style={[styles.kind, { backgroundColor: colors.goldDark }]}>MYSTERY GOAL</Text>
              <Text style={styles.name}>{b.status === 'reached' ? 'You did it!' : '🎁 Keep going!'}</Text>
            </View>
            <ProgressBar
              value={b.progress}
              max={b.target}
              color={colors.gold}
              height={16}
              caption={b.status === 'reached' ? 'Ask a grown-up about your surprise!' : `${pct}% of the way to a surprise`}
              accessibilityLabel={`Mystery goal: ${pct} percent`}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm, marginBottom: space.md },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 3,
    padding: space.md,
    gap: space.xs,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  kind: {
    color: colors.white,
    fontFamily: fonts.heavy,
    fontSize: 12,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  name: { flex: 1, fontSize: font.large, fontFamily: fonts.heavy, color: colors.ink },
  check: { fontFamily: fonts.body, fontSize: font.large },
  goal: { fontSize: font.body, color: colors.ink, fontFamily: fonts.body },
  season: {
    backgroundColor: colors.goldLight,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.goldDark,
    padding: space.md,
    gap: space.xs,
  },
  seasonTitle: { fontSize: font.body, fontFamily: fonts.heavy, color: colors.ink },
  boxes: { flex: 1, flexDirection: 'row', gap: space.xs },
  box: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.parchmentEdge,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxNow: { borderColor: colors.royal, borderWidth: 3 },
  boxDone: { backgroundColor: colors.gold, borderColor: colors.goldDark },
  boxText: { fontFamily: fonts.heavy, color: colors.ink },
  badges: { fontSize: font.body, fontFamily: fonts.heavy, color: colors.ink },
  seasonCaption: { fontSize: font.small, color: colors.inkSoft, fontFamily: fonts.body },
  shelf: { fontFamily: fonts.body, fontSize: font.large },
});
