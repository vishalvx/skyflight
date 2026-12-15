# Skyflight

A calm 3D flight over endless low-poly hills, lakes and trees, made to stay open in a browser tab while you focus. Steer a bird with the keyboard, pick the time of day and the season, put on some music, and run a focus timer that shows the minutes left in the tab title.

![Third person: following behind a swallow over spring hills](docs/third-person.jpg)

![First person: through the bird's eyes at evening in autumn](docs/first-person.jpg)

## Run it

You need Node.js 20.19 or newer (22 recommended).

```sh
npm install
npm run dev      # http://localhost:5173
```

Other commands:

```sh
npm run typecheck   # TypeScript check
npm test            # unit tests (time-of-day, season, settings, focus timer, flight)
npm run build       # type check, then a production build into dist/
npm run preview     # serve the production build locally
```

Once the repository's Pages source is set to **GitHub Actions** (Settings, Pages), every merge to `main` publishes the page at `https://<owner>.github.io/skyflight/`.

## Controls

| Control | What it does |
| --- | --- |
| `←` `→` or `A` `D` | Turn left or right; the bird banks into the turn |
| `↑` `↓` or `W` `S` | Climb or dive |
| `V`, or the View buttons | Switch between third person (behind the bird) and first person (through its eyes) with a smooth camera move |
| Time of day | **Live** follows your clock, with a smooth sunrise and sunset. **Morning**, **Afternoon**, **Evening**, **Night** are fixed |
| Season | **Live** follows the month (northern hemisphere). **Spring** petals, **Summer** fireflies at night, **Autumn** leaves, **Winter** snow and pines |
| Music | **Quiet**, **Calm** or **Lofi**, with a volume slider. The music is composed live in the page with Web Audio, so there are no audio files |
| Bird | Swallow, crane or eagle |
| Focus | Pick 15, 25 or 50 minutes, then Start or Pause. The tab title shows the minutes left, and a soft chime sounds at the end |

With no keys pressed the bird levels out and glides. It cannot fly into the ground or water.

Your choices are saved in the browser and restored on the next visit. Browsers only allow sound after a click or key press, so music chosen in an earlier visit starts at your first one.

## Being kind to your computer

- Drawing is capped at 30 frames a second and stops completely while the tab is hidden. Music and the focus timer keep going.
- The buttons dim after a few seconds without mouse movement.

## How it is built

- Vite and TypeScript; [Three.js](https://threejs.org) draws with WebGL; Web Audio makes the music and chime. No server and no sign-in.
- `src/rules/` holds the plain rules for time of day (sky colours, sun and moon arcs) and season (month mapping, drifting effects, palettes). They have unit tests.
- `src/animals.ts` is the list of animals you can fly as. Each is a row of data (speed, wing span, flap rate, colours); a new animal is another row, plus a model builder if its body is not a bird's.
- `src/world/` is everything drawn: terrain and trees that stream in around the bird, sky, particles, the bird model and the camera.
- `src/flight.ts` is the flight model, `src/focus.ts` the focus timer, `src/audio/music.ts` the music.

Pull requests run a type check, the unit tests and a build. There are no browser end-to-end tests in CI.
