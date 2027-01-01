# Models and maps of Every World

These scripts build the files in `public/games/worlds`. They are not part of the site build.

- `characters.py` and `mh.py` make the beings from the MakeHuman base mesh and its clothes, which are released under CC0.
- `cars.py`, `wheels.py` and `shapes.py` make the cars and their wheels. They are original. Blender's Python module (`pip install bpy`) thins the meshes.
- `fetch-map.py` downloads open map data, and `cities.py` packs it into `cities/vegas.bin`, `nyc.bin` and `sf.bin`. The data is from OpenStreetMap contributors and the Overture Maps Foundation (ODbL), so the credit under the city map in the game has to stay.

Radio and sound effects in `radio/` and `sound/` are from Soundza; see `SOUNDZA-LICENSE.txt` beside them. Some were made with AI.

Run `python3 cars.py OUTDIR name` or `python3 characters.py` with numpy and Pillow installed.
