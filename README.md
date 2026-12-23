# Don't Laugh

A 3D co-op horror climbing game for 1 to 4 friends. First playable build.

Five zones: Dead Village, Whispering Forest (loud twigs), Ice Caves (slippery ice, falling
icicles), Howling Ridge (wind gusts) and Bell Summit. Five story pages are hidden on the way.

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
