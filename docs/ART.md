# Chore Legends art guide (3.0)

## Hero portraits (done)

30 paintings, 5 classes × 2 genders × 3 looks (base, armored, fully equipped), from Brad's 1.x art in
Drive (`Character images/Base images`). `tools/art/build_hero_art.py` writes them to
`app/assets/heroes/{class}_{gender}_{stage}.webp`. Gear is never drawn on the hero.

## Gear item cards (to make)

The 1.x Base44 app had 10 gear cards (a weapon and an armor for each class). They set the style for
all 3.0 gear. Viewed on Dec 10, 2026 at `media.base44.com/images/public/6997781ab84ba845360278dd/`:
warrior sword and lion plate, rogue twin daggers and dark leather, mage fire-crystal staff and star
robe, ranger leaf bow and leaf leather, healer sun staff and white-gold armor. **Export them from
Base44 before it is cancelled.**

**Style, matched to those cards:**
- Square card, 1024 × 1024, the item centred and filling about 70% of the card.
- Painted cartoon look with bold dark outlines, bright highlights, kid-friendly (no blood, no skulls).
- Ornate filigree frame around the edge. The 1.x cards use gold; in 3.0 the frame colour shows the tier.
- Background: a soft cosmic swirl behind the item. The 1.x cards use deep purple.

**Tier frames and backgrounds** (match `TIER_COLOR` in `app/src/lib/heroArt.ts`):

| Tier | Frame | Background swirl |
| --- | --- | --- |
| Common | plain iron grey | slate blue |
| Uncommon | green bronze with leaf curls | forest green |
| Rare | polished blue steel | deep blue |
| Epic | violet silver with gems | purple (the 1.x look) |
| Legendary | gold filigree with jewels (the 1.x frame) | gold and purple with sparkles |

**The 36 items** (names live in `content/packs/core/gear.json`; the starter column needs no card):

| Slot | Starter | Common | Uncommon | Rare | Epic | Legendary |
| --- | --- | --- | --- | --- | --- | --- |
| Helmet | Cloth Cap | Iron Helm | Guard Helm | Silver Crest Helm | Dragon Helm | Crown of Legends |
| Weapon | Stick | Bronze Sword | Steel Sword | Storm Blade | Dragon Fang | Legend Blade |
| Shield | Pot Lid | Wooden Shield | Iron Shield | Lion Shield | Dragon Shield | Sun Shield |
| Chest | Tunic | Padded Vest | Chainmail | Knight Plate | Dragon Scale Armor | Legend Armor |
| Boots | Socks | Leather Boots | Swift Boots | Wind Boots | Cloud Walkers | Lightning Boots |
| Charm | Lucky Clover | Bead Charm | Gem Charm | Crystal Orb | Star Amulet | Heart of Legends |

That is 30 cards (6 slots × 5 tiers), plus 6 optional starter cards.

**How the cards are made (tested Dec 10, 2026):** Gemini Pro (Nano Banana) in Brad's Chrome, one card per
chat. Upload a 1.x card (for example the knight lion armor) as the style reference, then send the prompt
below. The test Common "Iron Helm" card matched the 1.x style closely: same painted cartoon look and
filigree frame, recoloured iron grey on a blue swirl. Other tools checked: the Canva connector can also
generate images (text or a reference image) as a backup; no skill or repo had an image generator;
Emerald Crown's `scripts/generate-asset-manifest.ts` is a good pattern for wiring many card images into
the app. Downloads land in Brad's Downloads folder; move them to Drive `Chore legends/Gear images/`.

**Prompt template** (one card at a time):
> Create a new image in exactly the same art style as the reference card I uploaded: a square 1:1 game
> item card, painted cartoon fantasy style for kids, bold dark outlines, bright highlights, the item
> centred and filling about 70% of the card, an ornate filigree frame around the edge, and a soft cosmic
> swirl background behind the item. This card shows a single [ITEM NAME]: [one-line look, friendly and
> kid-appropriate]. For this card the frame is [FRAME] and the background swirl is [BACKGROUND].
> No text, no hands, no characters, only the [item].

**Later:** the 1.x cards are class-themed. Class "signature" items (for example the mage's
fire-crystal staff as an Epic weapon for mages) can come with the character collection in 3.3.

**Files:** export each card as PNG into Drive `Chore legends/Gear images/{slot}_{tier}.png`
(tier 1-5). A build script like `build_hero_art.py` will resize them to WebP for the app.

## Gear cards in the app (Dec 10, 2026)

All 30 cards are done: 14 from Gemini (2048 px) and 16 from Canva (1264 px, Lion Shield as the style example).
Originals live in Drive `Chore legends/Gear images/` (the old 1.x gear art is in `Gear images/1x/`).
To change a card, replace its file in Drive, then run
`python3 tools/art/build_gear_art.py "<Gear images folder>"`, which writes `app/assets/gear/*.webp`
(512 px) and the generated `app/src/lib/gearArt.ts`. Screens show cards through `components/GearIcon.tsx`;
starter gear (tier 0) keeps its emoji.

## Island map art (Dec 10, 2026)

All 32 pieces were made in Canva on Dec 10, 2026, with two hero portraits as the style example: 15 island paintings
(896 x 1776, beach at the bottom, dock at the top), 15 boss portraits (funny, never scary; Captain Crumbbeard
redone without skulls), the sea chart and the Clean Sweep (cut out to `ship_transparent.png`). Originals live in
Drive `Chore legends/Map art/`. To change one, replace its file there and run
`python3 tools/art/build_map_art.py "<Map art folder>"`, which writes `app/assets/map/*.webp` and the generated
`app/src/lib/mapArt.ts`. The Adventure tab shows each island's painting behind its trail (dock at the top), boss
portraits on boss stops and story cards, the ship on the sail meter and the chart on the sea chart screen.
New islands without art keep the sea-colour and emoji look.

## Monster portraits (Dec 11, 2026)

One portrait per island roster monster (3 per island) and per island mini boss (2 per island), made in Canva on Brad's
current plan with the hero art and that island's boss as style references; funny, never scary. Hearthhaven's five
were the first (Dec 11). Originals live in Drive `Chore legends/Monster art/`, named `monster_{monsterId}.png` or
`mini_{islandId}_{stopId}.png`. Run `python3 tools/art/build_monster_art.py "<Monster art folder>"` to write
`app/assets/monsters/*.webp` (448 px) and the generated `app/src/lib/monsterArt.ts`. `src/lib/monsterPortrait.ts`
picks the picture for a battle monster id (boss portraits come from the map art); the trail, stop cards and the
battle screen show it, and anything without a portrait keeps its emoji.

## Battle sprites (Dec 12, 2026)

Battles use transparent cutouts of the portraits so fighters can move. `tools/art/make_sprites.py` cuts the
monster, mini boss and boss portraits out of their painted scenes with rembg (free, local; model
`isnet-general-use`), trims them and sets them on a square with the feet at the bottom. Originals live in Drive
`Chore legends/Monster sprites/` and `Chore legends/Hero sprites/` (the 30 class portraits, same cutter).
Build: `python3 tools/art/build_monster_art.py "<Monster art>" "<Monster sprites>"` (adds MONSTER_SPRITES,
MINI_BOSS_SPRITES and BOSS_SPRITES to monsterArt.ts) and `python3 tools/art/build_hero_sprites.py "<Hero sprites>"`
(heroSprites.ts). Check every cutout by eye: a bad one is simply left out of the sprites folder and that fighter
keeps its framed portrait in battle. Left out Dec 12: the Leaf Pile Gremlin (its leaves broke up) and the Sky
Citadel boss (castle bits stayed on); redo them with a plainer background in Canva if wanted.

The battle screen (`app/src/app/(kid)/battle.tsx`) fights on the island's blurred painting, with
`components/battle/Fighter.tsx` (idle bob, lunge, white hit flash, knockback, crit zoom, defeat poof or hop-away)
and `components/battle/Effects.tsx` (particle bursts per move, damage numbers, crit shake, boss banner, loot
reveal). Timing lives in `lib/battleFx.ts`; the phone's Reduce Motion setting removes all travel and zooms.


## Battle sounds

Eleven short effects live in `app/assets/sfx/` (about 60 KB in all): swish, hit, crit, hurt,
monster, pet, coin, victory, fled, boss and tap. They are made from plain waveforms by
`tools/audio/make_sfx.py`, so there is nothing to license or credit. To change one, edit its
function there and run `python3 tools/audio/make_sfx.py app/assets/sfx` (needs numpy and ffmpeg).

- Played through `app/src/lib/sound.ts` (expo-audio) at 60% volume, mixing with other audio.
- A grown-up can turn them off under Settings → Sound. That choice is saved on the device only.
- The expo-audio plugin is set to ask for no microphone and no background audio, so Android
  adds only `MODIFY_AUDIO_SETTINGS`, which never shows a prompt.
- Where each sound plays: swish (or pet chirp) when the hero moves, hit or crit when it lands,
  monster growl and hurt on the monster's turn, boss sting when a boss or mini-boss battle opens,
  then victory or fled with the result, and coin when loot is shown.
