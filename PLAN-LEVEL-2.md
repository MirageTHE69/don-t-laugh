# Level 2 plan: The Mountain Behind the Mountain

Status on 25 December 2026, all on this PC only:
- Built: the climbing rock (now in level 1 too), one physics for both levels, the big map with 6 zones and 11 campfires
  (433 m high, about 960 m by 965 m), rune stones, altar and mask of Thor, sword, web and Hulk in level 2, 60 lost bells, bouncy mushrooms, 5 old places, saving.
- Friends online in level 2 (up to 4): shared ghosts, powers, finds, names, voice, "Go to friend".
- Not built: the other secret missions and their gear, one energy bar with 4 troubles, the new ending.
- Smaller than the plan: the peak is 433 m, not 600 m.
Rules that stay: no Unity, Unreal, Blender, Firebase or Supabase. Everything free. Test on this PC first, upload only on command.

## The story link
Level 1 is today's mountain, and it stays as it is. When the bell rings, the clouds open and a far bigger mountain
stands behind it. The bell was only the first of three. The avalanche came from up there, and the villagers who ran
uphill never came back. Pip is the enemy here too, and he knows the way.

## What we learn from PEAK (ideas, not copies)
| PEAK does this | Our game today | Level 2 |
|---|---|---|
| Almost every surface can be climbed, with overhangs | The ground cannot fold over itself: no arches, no overhangs, no real caves | New rock system (step 1) |
| Peak at 1200 game units | 105 m | 600 m high, on land 800 m by 800 m (about 19 times the area of level 1) |
| Hunger, cold, injury and weight eat into one energy bar | Separate health and energy bars | One bar, with 4 troubles: hurt, hungry, cold, heavy |
| Energy returns after 1 s of rest, 2 s if empty, 20 per second | Returns after 0.7 s | Tune towards this, then test by playing |
| Stop to rest on small ledges or a piton | Rest only on flat ground | Small ledges and pitons |
| A quick lunge up the wall costs energy | Short leap | Longer lunge, risky and useful |
| Pull a friend up by hand | Give a friend energy | Reach a hand down and pull |
| Each zone has its own danger and strong colour | 5 zones, mostly dark blue | 6 zones, each a different colour |

## The map, bottom to top
1. **Broken Valley** (0-80 m): wide open. Ruined mill, frozen river, three ways up. Danger: thin ice.
2. **Giant Pines** (80-180 m): climb huge trees, rope bridges, old logging lift. Danger: things that copy your friends' voices.
3. **Hanging Quarry** (180-290 m): arches, cranes, tunnels. Danger: falling rocks when you are loud.
4. **Glass Glacier** (290-400 m): blue ice, deep cracks, ice caves. Danger: cold, slippery walls.
5. **Storm Teeth** (400-520 m): thin spikes with gaps. Danger: wind and lightning.
6. **The Second Bell** (520-600 m): an upside-down village hanging in the clouds. New ending.

Each zone has two campfires, one easy long way, one hard short way, and four secrets.

### Room to roam
You can walk all the way round the mountain, not only up it. Going off the path is always worth it:
- **Places to find**: a frozen lake with a sunken church, an abandoned fairground, a crashed plane, a watchtower, hot springs, a hidden valley with deer.
- **Fun ways to move**: sledges down the snow, zip lines, the old cable car, a mine cart, bouncy mushrooms, the kite.
- **Things to play with friends**: snowball fights, sledge races with a clock, a stone-stacking game, silly hats to collect.
- **Small surprises**: chests, story pages, animals, and Pip's traps. Something to find about every 40 metres.
- **A paper map** that starts empty and draws itself as you explore. Fires you have lit can be used to travel back.

## Secret missions: every one gives climbing gear
The gear belonged to villagers who never came back. Find where they stopped, finish what they started, and they give it to you.
Nothing on screen tells you where. You follow a sound, a light, footprints or a page.

| Lost villager | Secret mission | Reward |
|---|---|---|
| Otto, the miner | Follow the tapping in the dark tunnel without a light | **Pitons**: hammer in, hang and rest anywhere |
| Rosa, the baker | Carry her warm bread up to the pines before it freezes | **Oven stone**: keeps the group warm |
| Mr. Aldo | Sit through his jokes in the ruined theatre. Do not laugh | **Long rope**: hang it so friends can climb it |
| The twins | Hide and seek. Find both before Pip does | **Kite**: glide across gaps |
| The postman | Deliver a 50-year-old letter to the highest house | **Ice claws**: grip smooth ice |
| The bell maker | Find three pieces of the cracked bell | **Bell hook**: throw and swing |

### The big gift: the Mask of Thor
One mask is hidden in the world, and it is the hardest secret.
- **How to get it**: three old rune stones stand far apart, off the path. Wake all three, then climb to the altar in Storm Teeth during a storm, and hold on when the lightning hits.
- **Putting it on**: the sky goes dark, lightning strikes you, and armour, a cape and a hammer fly onto you piece by piece.
- **Powers**: throw the hammer and it comes back; call down lightning on ghosts; slam the ground; ride the hammer for one short flight.
- **Fair play**: it lasts 60 seconds, then needs a storm or a campfire to charge. Thunder is loud, so Pip always hears it. One mask for the whole group, and it can be thrown to a friend.
- **Our own look**: Thor is an old Norse god, so anyone may use him. We draw our own: iron mask, fur, runes and a stone hammer. We do not copy Marvel's costume, hammer or helmet.

Gear is heavy, so a group must share it out. Twelve smaller caves hold food, bandages and story pages.

## Making it look real, not fake
- **Rock**: large carved shapes with layers and cracks, moss and snow only on top, darker underneath. No flat bumpy sheets.
- **You can read the wall**: a ledge you can stand on always has a lighter top.
- **Light**: morning at the bottom, storm in the middle, night at the top. Mist between far mountains.
- **Characters**: all four climbers reach Bruno's new quality. Real hands on the rock, bags that swing, gear you can see.
- **Free models**: only made by us, or free with a clear licence (CC0). A list of every source is kept in the project.

## Order of work
Each step ends with something you can play. We go on only when you like it.
1. **Test wall** (small): one 30 m cliff with an arch, an overhang, ledges and a cave, in the new rock system. Must keep 50+ frames per second on this PC. It also tests loading the land in pieces around you, which a world this big needs. *This is the risky step. If it fails, we find out early.* **Built (25 December 2026), waiting for your verdict on look and feel.** 50 to 67 frames per second on this PC. The files are `shared/rock*.js`, `src/rock-land.js` and `src/level2.js`.
2. **Climbing feel**: new energy bar, rest on ledges, lunge, hand pull, sliding when tired, falls that hurt.
3. **Broken Valley** at full quality, with Otto's mission, the pitons and one campfire.
4. **Gear and the other missions**, working online with 4 players.
5. **Roaming**: map, sledges, zip lines, fires to travel between.
6. **The other five zones**, one at a time, each with its own look, danger and sound.
7. **The Mask of Thor**: armour, hammer, lightning, storm and mission.
8. **The three other climbers** brought to Bruno's quality.
9. **Second Bell ending**, level choice in the menu, full online test. Then upload, on your command.

## Limits
- Free server: the mountain is built on each player's PC, so a bigger map costs the server almost nothing.
- Download: stay under 25 MB in total (about 9 MB today). Level 2 loads only when it is needed.
- Old saves and level 1 keep working.

## Decisions for you
1. **Hulk and web swing** make climbing too easy: they can skip whole walls. Suggested: they stay in level 1, and in level 2 the Mask of Thor is the big power, because it runs out and must be charged.
2. **Hulk belongs to Marvel.** Suggested: turn him into our own angry green yeti before more people play.
