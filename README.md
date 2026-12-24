# Don't Laugh

A 3D co-op horror climbing game for 1 to 4 friends. First playable build.

Five zones: Dead Village, Whispering Forest (loud twigs), Ice Caves (slippery ice, falling
icicles), Howling Ridge (wind gusts) and Bell Summit. Five story pages are hidden on the way.

Reach campfires to set your respawn point. Solo play unlocks a shortcut on the
main menu to the highest campfire reached in this browser. This starts a new
run there with fresh stats. The village start remains available.
At the summit, gather everyone at the bell, hold E for three rings, then
stay quiet through Pip's jokes. Hold E during the punchlines to resist laughing.

Press B or Tab to open the four-slot backpack. Click the Summit Bell Blade in slot 1
to draw or stow it, or press 1 during play. Climbing and other two-handed actions
automatically put the blade away. Draw it again when your hands are free.
Wear the Webcrawler mask from slot 2 or press **2** to toggle it. Aim the crosshair
at scenery, a ghost or a teammate and hold **C** to fire at that exact spot.
Hold **C** on a teammate or ghost to reel them toward you. Release to let go.
On scenery, high hits swing you, low hits pull you forward, and missing leaves you in free fall.
Hold **C** to climb close to a high anchor. Steer with WASD, look toward the next tree and
release **C** for an upward and forward boost. Hold it again in midair to chain swings.
Space releases with a kick. Casting uses 6 stamina and holding costs 6 per
second. Webs reach up to 40 metres and automatically stow the sword.
The mask stays on when you climb or draw your sword.
Each room shares one Webcrawler mask. The host starts with it. Aim toward a friend
and press **G** with the backpack closed to throw it, worn or packed. A catch puts
it in their slot 2. On a miss, walk to the glowing ring and press **G** to collect it.
It returns after 20 seconds unattended. If the holder leaves, the next climber gets it.

Press **3** on open ground to become Hulk or return to normal. Transforming
packs the sword and mask. Use a movement key and **Space** for a long leap.
On the ground, click or tap **R** (under 0.28 seconds) to alternate fists.
Each punch deals 25 damage, costs no stamina and launches ghosts up to 5 metres.
Hold **R** on the ground for 0.75 seconds to smash for 35 stamina. Releasing
after the tap window but before impact cancels the charge. The six-metre shockwave deals 50 damage to ghosts
and 25 to teammates, with knockback. The raised earth settles automatically.
Hold **R** in the air for a tenth of a second to commit to a dive for 35 stamina.
The drop from your highest point to landing increases damage and radius up to
100 ghost damage, 50 teammate damage and 10 metres at a 12-metre drop.
A dive protects you from landing damage. Hold the left mouse button and move
toward the wall to climb in giant form. Low ceilings return you to normal.

Press **R** or right-click with the mouse captured to slash once the sword is drawn.
Tap repeatedly to alternate diagonal and rising slashes for 25 damage each.
Hold **R** for 0.75 seconds to automatically unleash an overhead power slash.
It costs 35 stamina on release, deals 50 damage and knocks ghosts back up to
3.5 metres. Release during the countdown to cancel without spending stamina.
The charged slash sends a wave up to 12 metres in the direction your climber
faces. It passes through ghosts and stops at solid obstacles. Each ghost can
take damage only once from the blade and wave combined.
Little ghosts vanish for 20 seconds on one hit. Pip staggers for one second
per hit and vanishes for 15 seconds when his 75 HP runs out. The summit bell can
summon him earlier. Teammates are immune. Turn off your light with F if
little ghosts keep fleeing before you can reach them.

Pip hunts by sound. Freeze in silence to lose him, or run to a campfire. Little ghosts
hate flashlights; jump to shake one off. The optional microphone switch
lets him hear how loud you are.

Voice chat (pause card: hold V, or always on) goes directly between players, louder when
they are close. Players in a room can therefore see each other's internet address, so share
room codes only with friends. Nothing is recorded.

## Play on this PC
1. `npm run server` starts the online rooms.
2. In a second terminal, `npm run dev`, then open http://localhost:5173
3. Create a room and give your friends the 5-letter code.

`npm run bot -- ROOMCODE` sends in a robot friend for testing.

## Play over the internet
Live at https://game-production-79a4bd89.up.railway.app (Railway free trial, one copy, sleeps
when empty). After changing the game, upload it again with `railway up --service game`.
Always keep exactly one copy running, because rooms live in its memory.

`npm run desktop` uses the server on this PC, for testing. `npm run desktop:live` uses the live
server; its address is in `.env.desktop`.
Any always-on Node host works: build with `npm install && npm run build`, start with
`npm start`. The port comes from `PORT`. There is no database.

Voice chat needs `https` when the game is opened as a web page. It uses Google's public
STUN server so players can find each other (change it with `STUN_URL`). Some strict
networks also need a TURN relay: set `TURN_URL`, `TURN_USER` and `TURN_PASSWORD`.

## Folders
- `shared/` the mountain, the movement rules and the ghosts' rules
- `server/` online rooms
- `src/` graphics, characters, sound, menus
- `desktop/` the desktop window
- `test/` run with `npm test`
