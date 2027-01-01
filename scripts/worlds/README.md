# Models and maps of Every World

These scripts build the files in `public/games/worlds`. They are not part of the site build.

- `characters.py` and `mh.py` make the beings from the MakeHuman base mesh and its clothes, which are released under CC0.
- `kin.py` makes the other peoples on top of `characters.py`: `python3 kin.py ASSETS OUTDIR name`. Every species in `src/features/species/species.ts` has a body, a face in `faces/` and a ship in `ships/`. The ships are drawn in `src/features/worlds/engine/caseships.ts` after the cases in `src/features/worlds/cases.ts`.
- `cars.py`, `wheels.py` and `shapes.py` make the cars and their wheels. They are original. Blender's Python module (`pip install bpy`) thins the meshes.
- `fetch-map.py` downloads open map data, and `cities.py` packs it into `cities/vegas.bin`, `nyc.bin` and `sf.bin`. The data is from OpenStreetMap contributors and the Overture Maps Foundation (ODbL), so the credit under the city map in the game has to stay.

Radio and sound effects in `radio/` and `sound/` are from Soundza; see `SOUNDZA-LICENSE.txt` beside them. Some were made with AI.

Run `python3 cars.py OUTDIR name` or `python3 characters.py` with numpy and Pillow installed.

## Walking and running

`motion.py` turns three recorded loops (standing, walking, running) into `src/features/worlds/engine/motion.ts`. They come from the Universal Animation Library by Quaternius (CC0 1.0), as packed in the npm package `@pmndrs/viverse`.
Run: `python3 -I scripts/worlds/motion.py <folder with idle.glb, walk.glb, run.glb> public/games/worlds/human.glb src/features/worlds/engine/motion.ts`
