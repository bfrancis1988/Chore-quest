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

**Prompt template** (for an image tool, one card at a time):
> A single [ITEM NAME], [one-line look], centred on a square game item card. Painted cartoon fantasy
> style for kids, bold dark outlines, bright highlights. Ornate [FRAME] filigree frame around the edge,
> soft [BACKGROUND] cosmic swirl behind the item. No text, no hands, no characters.

**Later:** the 1.x cards are class-themed. Class "signature" items (for example the mage's
fire-crystal staff as an Epic weapon for mages) can come with the character collection in 3.3.

**Files:** export each card as PNG into Drive `Chore legends/Gear images/{slot}_{tier}.png`
(tier 1-5). A build script like `build_hero_art.py` will resize them to WebP for the app.
