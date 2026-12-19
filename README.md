# CARTS — Skybound

**[▶ Play CARTS Skybound in your browser](https://kanishkfinds.github.io/carts-skybound/)**

Launch a parachute-equipped car from opposing highland viaducts and land on one circular target above an alpine reservoir. Choose 1v1, 2v2 or four-player free-for-all. Select **View arena** for an overhead look at both launch points.

## Quick start

Use a modern browser with WebGL 2. The game loads modules and binary assets over HTTP or HTTPS. To play locally, run this from the extracted project folder.

```sh
python3 -m http.server 8080 --directory dist
```
Then open http://localhost:8080. For real peer-to-peer rooms, use an HTTPS deployment (or localhost).

## Controls

- **W / ↑** — accelerate on the runway; glide faster in flight
- **S / ↓** — brake on the runway; flare (slow glide and descent)
- **A/D or ←/→** — steer
- **Space** — deploy the single-use parachute after launch
- **C** — change between chase and tactical camera
- **Esc** — return to lobby
- Touch controls are available on phones and tablets.

Hold W to the end of the ramp, then release W and tap Space just after launch. In light wind, approximately 0.2 seconds after takeoff is a useful starting point. Steer gently against the wind. For the last few metres, S reduces speed and limits the slide on landing.

The score uses the distance from the center of the target to the center of the car at the end of each attempt. If the center is precisely on a boundary, the inner ring wins.

| Zone | Distance from center | Points |
| --- | --- | --- |
| Gold | Up to 6 m | 5 |
| Red | Over 6 to 13 m | 4 |
| Blue | Over 13 to 21 m | 3 |
| Black | Over 21 to 29 m | 2 |
| White | Over 29 to 38 m | 1 |
| Miss, crash or knocked off | Outside or eliminated | 0 |

Cars can knock opponents out of scoring zones. Each attempt lasts up to 42 seconds and ends early after the cars settle. The highest total after 3, 5 or 7 attempts wins. Equal totals tie.

**Free-for-all:** four individual drivers. **Team battle:** teal (slots 1 + 3) versus amber (slots 2 + 4); combined points decide the winner.

## Multiplayer

### 1v1 with a six-character room code

1. Both drivers open the same hosted version. Enter a name and select **Duel**.
2. The host chooses 3, 5 or 7 attempts and selects **1V1 Room → Create Room**.
3. Copy the six-character code or the invite link and send it privately to one opponent.
4. The other driver selects **1V1 Room**, enters the code and presses **Join**. An invite link fills in the code automatically.
5. The host checks the connected name and presses **Start Duel**. Each driver starts on a different ramp. There are no other cars. The host can start another match after the results.

Keep the host tab open and active. Leaving ends the room. Anyone with the code can take the second seat until the room fills. Create a new room if the wrong driver joins. **Practice vs bot** is available without a connection to a second driver.

The bundled PeerJS 1.5.5 client uses the public PeerJS Cloud for signaling and its default ICE configuration. The host runs the simulation and sends match updates over WebRTC. The other driver sends steering, throttle, brake and parachute input. The signaling provider handles connection information, and direct peers may see each other's network addresses. Do not use sensitive information in player names. Cloud availability and network restrictions may prevent connections.

### Four-player modes across devices

1. All players open the same HTTPS game URL. Choose a name.
2. Host selects mode and number of attempts, opens **Multiplayer room → Host a room** and selects **Generate invite**.
3. Send the generated invitation text to one friend through a private chat.
4. Friend opens **Multiplayer room → Join a room**, pastes the invite, presses **Create response** and sends the response text back.
5. Host pastes the response and presses **Connect friend**. Repeat for each friend, up to three.
6. Host starts the match. Empty slots are driven by bots.

The four-player flow uses browser-native WebRTC data channels with manual signaling and a public Google STUN endpoint. The host is authoritative for match simulation and scoring. There is no dedicated matchmaking, account, TURN relay or anti-cheat service. Some restrictive NAT/network configurations cannot establish direct connections; share invite/response codes only with your intended friend (they contain connection metadata). Closing the host ends the session. Treat multiplayer as experimental.

### Same computer testing

For four-player modes, open the hosted game in multiple tabs in the *same browser profile and origin*. In **Multiplayer room → Same browser**, use the same room code, host in one tab, join in the others, then start from the host. Uses BroadcastChannel; this is not cross-device networking. For solo practice use **Play with bots**.

## Deploy to GitHub Pages

1. Create a GitHub repository for your personal project.
2. Extract this source ZIP and push the project files to the repo's default branch, usually `main`.
3. In the repository, go to Settings → Pages → Build and deployment → Source → **GitHub Actions**.
4. The included workflow uploads the `dist/` folder as a Pages artifact on pushes to `main`. If your branch is named differently, update the workflow trigger or run the workflow manually.
5. Open your published Pages URL. No build step, environment keys, or paid server is required.

Alternative: copy everything inside `dist/` to the repository root, then use the Pages “Deploy from a branch” option and root folder.

## Architecture

- `dist/index.html` — game layout, setup, multiplayer rooms, HUD and touch controls.
- `dist/style.css` — responsive interface.
- `dist/engine.js` — simulation, arena configuration, bot AI, collision, round scoring and team logic.
- `dist/render.js` — GPU setup, model and texture loading, camera, animation and canopy.
- `dist/models.js`, `dist/course.js`, `dist/sky.js` — Strada model decoding, alpine environment, ramp surfaces and scoring markings.
- `dist/duel.js` — PeerJS signaling, admission, disconnect handling and message routing for 1v1.
- `dist/app.js` — input, sound, HUD and multiplayer transport.
- `tests/` — simulation, scoring, asset geometry and room controller tests. Room tests use an in-memory transport. Test connectivity from two devices on the deployed URL before relying on a specific network.

Run `node --test tests/*.cjs tests/*.mjs` with Node 22.18 or later. The included Pages workflow runs these tests before deployment.

## Credits

The [reference video](https://youtu.be/G8TPQPtq8d8) inspired the driving, gliding and precision landing mechanics. CARTS has its own course, physics and scoring implementation.

[Strada by Leonxlnx](https://github.com/Leonxlnx/Strada) supplies the Corsa 6S with both geometry variants, the viaduct segment fitted to each launch ramp, terrain survey, clouds, snow peaks, rock, forest cover, water waves and pavement textures. The chute carries over from CARTS. The road markings and scoring zones are drawn by the game. See `dist/assets/strada/ATTRIBUTION.txt` and `STRADA-LICENSE.txt` for resources, adaptations and credits. Three.js and [PeerJS](https://peerjs.com/) ship locally with MIT notices in `dist/vendor`. Keep those notices with redistributed copies.
