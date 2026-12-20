# Skyflight

A calm 3D flight over endless hills, lakes and woods of real 3D models, made to stay open in a browser tab while you focus. Fly as a hawk, eagle or parrot with the keyboard, pick the time of day and the season, put on some music, and run a focus timer that shows the minutes left in the tab title.

![Third person: following behind a hawk over spring hills](docs/third-person.jpg)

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
npm test            # unit tests (time-of-day, season, settings, focus timer, flight, bird wing motion, seasonal models, credits and triangle budget)
npm run build       # type check, then a production build into dist/
npm run models      # rebuild public/models from assets/models.json (see below)
npm run textures    # rebuild public/textures from assets/textures.json
npm run preview     # serve the production build locally
```

Once the repository's Pages source is set to **GitHub Actions** (Settings, Pages), every merge to `main` publishes the page at `https://<owner>.github.io/skyflight/`.

## Controls

| Control | What it does |
| --- | --- |
| `←` `→` or `A` `D` | Turn left or right; the bird banks into the turn |
| `↑` `↓` or `W` `S` | Climb or dive |
| `V`, or Third person / First person | Switch between the close follow view and the view through the bird’s eyes. The camera cuts when reduced motion is enabled |
| Hold `F` or Front | Briefly see the bird from an angle ahead of it. Release to return to the previous view without changing settings |
| Time of day | **Live** follows your clock, with a smooth sunrise and sunset. **Morning**, **Afternoon**, **Evening**, **Night** are fixed |
| Season | **Live** follows the month (northern hemisphere). **Spring** petals, **Summer** fireflies at night, **Autumn** leaves and orange trees, **Winter** snow, bare trees and snowy mountains |
| Music | **Quiet**, **Calm** or **Lofi**, with a volume slider. **Quiet** has no music, only the sound of the air. The sound is made live in the page with Web Audio, so there are no audio files |
| Bird | Hawk, eagle or parrot, each with its own feather paint and wing rhythm |
| Focus | Pick 15, 25 or 50 minutes, then Start or Pause. The tab title shows the minutes left, and a soft chime sounds at the end |

With no keys pressed the bird levels out and glides. Flight has basic physics, with no physics engine: speed stays between 9 and 24 m/s and settles at 14 m/s, climbing slows the bird and diving speeds it up, it banks at most 35 degrees into a turn, and a soft pull-up lifts it when it comes within 6 m of the ground or water. It does not collide with trees. The model, the feather tips at the edge of first person, and the wing sound follow the same beat. The wings work harder in a climb and ease into a still glide in a dive.

Your choices are saved in the browser and restored on the next visit. Browsers only allow sound after a click or key press, so music chosen in an earlier visit starts at your first one.

## Air and sound

Wind rises with speed, the wings whoosh with each beat, leaves hiss when the bird skims the ground, songbirds call in daylight outside winter, and the bird you fly calls now and then. Low clouds sit within the bird's reach: flying into one whites out the view and muffles the wind until the bird comes out the far side. The volume slider sets all of it; at zero nothing plays.

## Being kind to your computer

- Drawing is capped at 30 frames a second and stops completely while the tab is hidden. Music and the focus timer keep going.
- The buttons dim after a few seconds without mouse movement.

## How it is built

- Vite and TypeScript; [Three.js](https://threejs.org) draws with WebGL; Web Audio makes the music and chime. No server and no sign-in.
- `src/rules/` holds the plain rules for time of day (sky colours, sun and moon arcs) and season (month mapping, drifting effects, palettes). They have unit tests.
- `src/animals.ts` is the list of animals you can fly as. Each is a row of data (wing span, flap rate and the model file with its scale, glide pose and facing); a new animal is another row and another model.
- `src/world/` is everything drawn: terrain that streams in around the bird, the nature models (`nature.ts`), sky, particles, the bird (`glbBird.ts`) and the camera. Only the bird in use is downloaded.
- Trees, rocks, bushes, grass and flowers are drawn as instanced meshes: the full model within 300 m and a camera-facing picture of it beyond. Eight mountains ring the horizon.
- Hills use slope shading, grain and photographed relief. View-distance haze separates the ridges, and trees vary in tone within each season.
- Add `?stats` to the address to see triangles, draw calls and frame time in the corner. The busiest view is kept under 300,000 triangles.
- `src/flight.ts` is the flight model, `src/focus.ts` the focus timer, `src/audio/music.ts` the music.

## Models

The 3D models are free models from [Poly Pizza](https://poly.pizza) (CC0 and CC BY 3.0); [CREDITS.md](CREDITS.md) names each one with its author, link and licence. `assets/models.json` lists them. `npm run models` downloads the originals into `.model-cache/` (not committed) and shrinks each into `public/models/` with [glTF-Transform](https://gltf-transform.dev): textures at most 1024 px as WebP, geometry compressed with meshopt, some trees simplified. The bird paint is rebuilt from the credited originals, along with the eagle and parrot’s head shapes. The ground and rock textures come from [Poly Haven](https://polyhaven.com) (`npm run textures`). The models and textures together are under 3.5 MB.

Pull requests run a type check, the unit tests and a build. There are no browser end-to-end tests in CI.
