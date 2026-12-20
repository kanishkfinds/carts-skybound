# CARTS — Skybound

**[▶ Play CARTS Skybound in your browser](https://kanishkfinds.github.io/carts-skybound/)**

Launch a parachute-equipped car from one of two opposing 300 m ramps and land on a 19 m circular target 602 m from either launch lip above an alpine reservoir. Choose 1v1, 2v2 or four-player free-for-all.

## Quick start

Select **Play with bots** to start the default four-driver free-for-all against three bots. Choose **Teams** for a 2v2 match or **Duel** for a single opponent. Multiplayer rooms remain available beneath the bot button.

Use a modern browser with WebGL 2. The game loads modules and binary assets over HTTP or HTTPS. To play locally, run this from the extracted project folder.

```sh
python3 -m http.server 8080 --directory dist
```
Then open http://localhost:8080. See Development and verification for local online play.

## Performance

Start with **Auto** in the top bar. It adjusts resolution, shadows, water reflections and model detail to keep the frame rate steady. Select **Fast** for the lowest rendering cost or **High** for full detail. The browser remembers the setting.

Physics runs at 120 steps per simulated second. The camera follows the car and online clients interpolate server updates.

## Sound and speed effects

The Corsa 6S engine revs with the throttle and shifts gears on the ramp. Wind and speed lines build during free fall and fade under the chute. Every touchdown on the board makes a metallic crash sound, including safe landings. The sound has no effect on scoring.

Use the music button to mute or unmute. The overhead camera and the reduced motion setting on your device hide the speed lines. The engine and impact sounds use Strada’s MIT-licensed sonic-power and sonic-foley modules.

## Controls

- **W / ↑** — accelerate, flip forward in free fall or extend your glide
- **S / ↓** — brake on the ramp or after landing, or gently slow your glide under the chute (about 76 to 50 km/h over several seconds in still air)
- **A/D or ←/→** — steer
- **Space** — arm the parachute on ascent or open it during free fall
- **C** — change between chase and tactical camera
- **Esc** — return to lobby
- Touch controls are available on phones and tablets.

Hold **W** for the full run down the ramp. Release it when the car leaves the lip. Tap **Space** during the climb to open the chute at the top of the arc. You can also arm it in the final 15 m of the ramp. For a longer free fall, wait until the car starts descending before you tap. The canopy needs about 0.8 seconds to inflate. Opening too close to the target can cause a crash.

Before the chute opens, hold **W** to flip forward. **A/D** turn and bank the car. Opening the chute levels the car.

Each attempt draws a new crosswind of 0.06–0.16 m/s toward the east or west. Everyone in a room gets the same wind for that attempt. The HUD shows **E** or **W** and an arrow relative to your starting ramp. Steer gently against the arrow. The map previews a glide with the controls released. White shows touchdown, green predicts a braked stop and orange predicts a coasting stop. Other cars can change the outcome. At normal glide speed you can slide about 11 m across the 19 m board. Hold **S** on touchdown to shorten the slide. On a touch screen, use **Drive**, **Chute**, the steering arrows and **Brake**.

The score uses the distance from the center of the target to the center of the car at the end of each attempt. If the center is precisely on a boundary, the inner ring wins.

| Zone | Distance from center | Points |
| --- | --- | --- |
| Gold | Up to 1.5 m | 5 |
| Red | Over 1.5 to 3.25 m | 4 |
| Blue | Over 3.25 to 5.25 m | 3 |
| Black | Over 5.25 to 7.25 m | 2 |
| White | Over 7.25 to 9.5 m | 1 |
| Miss, crash or knocked off | Outside or eliminated | 0 |

Cars can knock opponents out of scoring zones. Each attempt lasts up to 42 seconds and ends early after the cars settle. The highest total after 3, 5 or 7 attempts wins. Equal totals tie.

**Free-for-all:** four individual drivers. **Team battle:** teal (slots 1 + 3) versus amber (slots 2 + 4); combined points decide the winner.

## Online play

Each room has two human seats. **Duel** is 1v1. In **Teams** each person has a bot teammate. **Free-for-all** adds two independent bots. The creator selects the mode and 3, 5 or 7 attempts.

1. Choose **Multiplayer Room** and **Create Room**. Send **Copy Link** to a friend, or give them the four-character code. If clipboard access fails, copy the selected text manually. Anyone with the code can take the open seat.
2. Open the invite and choose **Join**, or enter the code in Multiplayer Room. Both players choose **Ready to Play**. The same server countdown starts for both.
3. Both players can vote for a rematch after results. Leave deliberately with the lobby button or Esc. A dropped connection pauses play. Keep the same tab open or reload it to reclaim the seat within 45 seconds of server detection. Closing the tab can lose the session.

## Host on your Linux PC

You can keep the game on GitHub Pages and run online matches at home. No Render deployment or config.js edit is needed. Your PC must stay awake and online. Only the host needs [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel). The game API becomes publicly reachable, including room creation. Share invitations with trusted friends. A link contains your public Tailscale machine and network DNS names. Use a non-personal machine name if desired.

On a desktop Linux system with systemd, Git, Python 3, curl and sudo, run the following once as your regular user. If you already have an up-to-date checkout, just run the last line from its root.

```bash
mkdir -p "$HOME/Documents/ChatGPT"
cd "$HOME/Documents/ChatGPT"
git clone https://github.com/kanishkfinds/carts-skybound.git carts-pc
cd carts-pc
bash start-server.sh
```

1. Follow the terminal prompts. The launcher can install Node and npm on apt-based systems and uses a private Node 22 runtime if the system version is too old. It offers the official Tailscale installer if needed. Review and approve installation, sign in to Tailscale and follow its Funnel authorization link. If asked, enable MagicDNS and HTTPS certificates. Rerun the launcher if the first run ends while waiting for authorization.
2. Bookmark the GitHub Pages game URL printed in your terminal, including its **#host=** fragment. Open the printed health URL from a phone on mobile data. Wait for DNS and certificate provisioning if needed. Expect `{"ok":true,"protocol":1}`.
3. Start a Duel from the bookmarked game URL. Use **Copy Link** so your friend gets both the server and room code. A code alone works only when both players opened the same host URL. Never share a Tailscale sign-in or approval URL. Test a match from two networks.
4. Use `bash start-server.sh status` for health, latest connection counts and tunnel information. Use `bash start-server.sh logs` for service logs. Counts are logged when they change. If Funnel fails, check `sudo tailscale funnel status`, your account permissions and sign-in state. Some networks block port 8443. Polling cannot bypass a blocked port.
5. Use `bash start-server.sh stop` to turn off the game's Funnel and disable the game service. To update from this checkout run `git pull --ff-only && bash start-server.sh` between matches. Restarting clears rooms.

The launcher copies only server code, dependencies and the simulation to `~/.local/share/carts-skybound`. The user service `~/.config/systemd/user/carts-skybound.service` restarts after crashes and runs at boot using loginctl linger. Tailscale runs as a system service and keeps the background Funnel. Reserve loopback port 39731 for this game and HTTPS port 8443 for its Funnel. Stop the Funnel before repurposing the local port. The stop command leaves Tailscale and user lingering enabled because other services may rely on them. The self-hosted browser test uses `TEST_PC=1 node test/browser.cjs` from server with Playwright installed. It checks host and invite selection against a local substitute for the tunnel.

## Deploy the multiplayer server

GitHub Pages serves the static game. A separate, single Node.js instance runs matches. Without a host link, an empty `dist/config.js` URL disables online rooms and leaves bot play available. The server imports the same `dist/engine.js` as the game. **Deploy from the repository root** so both files exist.

### Render

1. Sign in to Render, choose **New → Blueprint**, connect this repository on `main` and select the root `render.yaml`. Review the free web service and deploy. Alternatively use [Deploy to Render](https://render.com/deploy?repo=https://github.com/kanishkfinds/carts-skybound).
2. For manual setup choose a Node web service, leave Root Directory blank, build with `cd server && npm ci --omit=dev`, start with `cd server && npm start`, and set Health Check Path to `/health`. Use Node 22 or newer. Keep one instance. Set `ALLOWED_ORIGINS=https://kanishkfinds.github.io`. Let the host supply PORT.
3. Copy the public HTTPS address from the dashboard. Append `/health` in a browser and expect `{"ok":true,"protocol":1}`. Continue with the frontend steps below.

[Render Free](https://render.com/docs/free) can sleep after 15 idle minutes and take about a minute to wake. Open the health endpoint before sharing a code. Free instance hours are shared across the workspace (750/month), and bandwidth and build quotas also apply. A sleep, redeploy or process restart drops all rooms. Avoid deploying during a match.

### Railway alternative

Create a project from this GitHub repository, leaving the repository root as the build context. Use the root Dockerfile and its default command. Set ALLOWED_ORIGINS as above, use one replica, set the health check to /health and generate a public domain in Networking. Use the injected PORT. Verify the HTTPS health URL. Check [Railway pricing](https://railway.com/pricing) before enabling the service as compute and traffic can incur charges.

### Connect GitHub Pages

1. Edit [dist/config.js](https://github.com/kanishkfinds/carts-skybound/edit/main/dist/config.js). Set `window.CARTS_SERVER_URL = "https://YOUR-SERVICE.onrender.com";` using your actual service origin. Omit /health and paths. This is public configuration. Never put credentials here.
2. Commit to main. Under GitHub **Settings → Pages** use **GitHub Actions**. Wait for [Deploy game to GitHub Pages](https://github.com/kanishkfinds/carts-skybound/actions) to finish. It checks the frontend and publishes only dist. Hard-refresh [the game](https://kanishkfinds.github.io/carts-skybound/) and verify [the published config](https://kanishkfinds.github.io/carts-skybound/config.js).
3. If using a custom domain or fork, change ALLOWED_ORIGINS to the exact browser origin (scheme, host and optional port, no repository path). Separate multiple origins with commas. Both polling and socket admission check this list. Use a TLS-terminating host that forwards upgrades and HTTP GET/POST on /socket.io/. Production pages require HTTPS and use secure WebSockets automatically. Do not cache socket requests.
4. From the game page, use the browser console to run `await fetch(window.CARTS_SERVER_URL + '/health').then(r => r.json())`. A CORS error usually means the origin differs from the deployed allowlist. Check the Network tab for successful polling requests and a 101 upgrade when supported. If upgrades are blocked, polling should continue.
5. Test a Duel with a friend in another country. Use different networks, such as Wi-Fi and mobile data. Verify names, countdown, wind, steering, chute and final scores on both screens. Try disabling one device’s network briefly and restoring it. Verify pause and recovery, vote for a rematch, then leave. A third browser should get a full-room message. Local tests alone do not establish international connectivity.

## Development and verification

Use Node 22+ from the repository root.

```sh
npm ci --prefix server
node --test tests/*.cjs tests/*.mjs
npm test --prefix server
ALLOWED_ORIGINS=http://localhost:8080 PORT=3000 node server/index.js
```

Run the static server from Quick start in a second terminal. For local play only, set the URL in dist/config.js to http://localhost:3000 and open http://localhost:8080. Restore the production URL before committing. Alternatively copy server/.env.example to server/.env, adjust it and use `node --env-file=server/.env server/index.js`. Set PROXY_HOPS only for a known trusted forwarding chain. The default uses the socket IP and may share rate limits across users behind a proxy.

The backend tests use real polling and WebSocket connections on ephemeral ports. The optional browser test uses separate Chromium contexts, a stub 3D renderer and real UI, client and server code. It blocks WebSocket for the second browser, interrupts the first connection and shortens the match by advancing the in-memory server to the final intermission.

```sh
cd server
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node test/browser.cjs
```

## Architecture

- The server owns seats, wind, countdown, bots, physics, collisions, points and results. Only the server advances an online match. Clients send five control bits with round and match numbers on changes and every 120 ms while playing. Inputs expire after 650 ms. The server runs 120 physics steps per simulated second, sends about 20 snapshots per second and guarantees phase updates over the active connection. Clients interpolate poses and discard stale sequences.
- Rooms live in one process with no database. A random per-seat token stays in session storage and is never included in invitations. The server limits packets to 4 KiB, handles up to 80 recognized events per socket per second, allows 120 connection attempts and 60 admissions per IP per minute, and caps rooms at 100. Empty seats expire after disconnect grace. Waiting and completed rooms expire after 10 idle minutes. These are small-project safeguards. Room codes are invitations, not account authentication.
- Reuse `dist/multiplayer.js` by loading the bundled Socket.IO client first and calling `MatchNetwork.connect({url,key,request,onStatus,onLobby,onSnapshot,onEnd})` with a distinct storage key per game. Requests use create (name, mode, rounds), join (name, code) or resume (stored session). The returned controller exposes ready(), input(round, buttons, changed), close() and transport. Adapt the simulation and input mapping on the server for a different game.

- `dist/index.html` — game layout, setup, multiplayer rooms, HUD and touch controls.
- `dist/style.css` — responsive interface.
- `dist/engine.js` — simulation, arena configuration, bot AI, collision, round scoring and team logic.
- `dist/render.js` — GPU setup, model and texture loading, camera, animation and canopy.
- `dist/models.js`, `dist/course.js`, `dist/sky.js` — Strada model decoding, alpine environment, ramp surfaces and scoring markings.
- `dist/app.js` — input, sound, HUD and multiplayer UI.

## Credits

The [reference video](https://youtu.be/G8TPQPtq8d8) inspired the driving, gliding and precision landing mechanics. CARTS has its own course, physics and scoring implementation.

[Strada by Leonxlnx](https://github.com/Leonxlnx/Strada) supplies the Corsa 6S with both geometry variants, three spans of the viaduct fitted to each launch ramp, terrain survey, clouds, snow peaks, rock, forest cover, water waves and pavement textures. The chute carries over from CARTS. The road markings and scoring zones are drawn by the game. See `dist/assets/strada/ATTRIBUTION.txt` and `STRADA-LICENSE.txt` for resources, adaptations and credits. Three.js and [Socket.IO](https://socket.io/) ship locally with MIT notices in `dist/vendor`. Keep those notices with redistributed copies.
