# City X-ray

A scroll-driven documentary about Toronto’s public services. At the harbour, a magnifier opens windows onto the question of where the city’s money goes. The journey picks up at a library door on Fort York Boulevard, follows a streetcar to the city budget, and returns to that same address after a visit to Toronto Reference Library.

## Run the project

From this project folder on macOS, double-click **Open_City_Xray.command**. The launcher requires Python 3 and prints the address it opens in your default browser. Leave its Terminal window open while reading. Press Control-C there to stop the server.

From a terminal on macOS, Windows, or Linux, you can also run this command from the folder that contains `index.html`.

```sh
python3 scripts/serve_local.py
```

On Windows, `py scripts/serve_local.py` also works. The server binds to an available loopback port. All photography, fonts, music, application code, D3, and chart data are included. External links in the field notes open the original sources.

## Explore

Scroll to travel in either direction. On release, the camera finishes its movement to a reading stop. The bottom track scrubs through the entire journey. The arrow buttons travel to the next or previous reading stop. **Scenes** opens the index. A reduced-motion preference selects a still frame for each stop.

Start over an original 4K illustration of Toronto Harbour at night. Move the magnifier across a tower or use **Explore the skyline** to inspect illustrated coins, bundled notes and a library desk. Touch and keyboard readers can visit the same three windows. An island ferry crosses the foreground water. At Fort York, choose which neighbourhood contains the door, then estimate how many of Toronto’s 158 neighbourhoods have no physical branch. Check your estimate to see the counted neighbourhoods, or skip straight to the reveal.

Board the 509 along Queens Quay. At City Hall the treemap is drawn directly over the lobby. Its areas divide $100 of the combined approved gross operating budget of the eight selected services. Select a service to inspect its receipt. The library tile opens into a receipt. Turn it over to compare gross and net. The journey then goes to the entrance at 789 Yonge Street, along a gallery and down a reference-library aisle. As a reader selects a book, compare branch counts with branches per 10,000 residents. Scrolling through either reading also changes the measure. Manual choices take precedence on that visit.

The return to Fort York resolves the opening choice. At the waterfront, move the X-ray across a headline, select **Show evidence** or **Reveal all three**, then look up a neighbourhood. The boundary conclusion recalls the estimate you submitted earlier.

**Sound off** enables the score and location ambience, including the field recording of the 509 on Queens Quay. The harbour continues to move while you read the opening and closing lines. **Scenes** offers separate music and effects controls. Field notes identify the exact Toronto locations, sources, dates and illustrative reading close-ups.

## Edit

| Path | Responsibility |
| --- | --- |
| `index.html`, `css/style.css`, `css/film.css` | Scene copy, framing, navigation and responsive layout |
| `assets/art/` | Registered 3840 × 2160 waterfront and interior plates and editable drawing sources |
| `assets/film/` | Landscape and portrait documentary edits, native forward/reverse editions, harbour loops and location credits |
| `js/film.js`, `js/reel-player.js`, `js/scroll-landing.js`, `js/main.js` | Playback direction, scroll geometry, reading stops, keyboard transport and caption timing |
| `js/harbour.js`, `js/opening-optic.js` | Shoreline framing, animated water, cutaway lens and optical transition to the film |
| `js/motion.js`, `js/route-geometry.js` | Neighbourhood boundary and Harbourfront 509 location tracing |
| `js/opening-optic.js`, `js/prediction.js`, `js/charts/lens.js` | Opening magnifier, estimate and closing X-ray |
| `js/labs.js`, `js/insets.js`, `js/charts/treemap.js`, `js/charts/libraryRates.js` | Two D3 exhibits and their detailed views |
| `js/field-notes.js`, `js/local-story.js` | Receipt, neighbourhood lookup and sources |
| `js/audio.js`, `assets/audio/` | Original score, room tone and interaction effects |
| `data/`, `data/raw/` | Cleaned data, methods and original source snapshots |

The five new photographic camera moves can be reproduced with `scripts/build_library_walk.py`. Source locations, credits and licenses are in `assets/film/library-approach-sources.json`. The documentary master edits can be rebuilt from the included source selects with `python3 scripts/build_story_film.py`. Then run `python3 scripts/build_motion_editions.py` to generate the 48 fps motion-interpolated playback editions. Rebuilding needs FFmpeg with libx264 and minterpolate, Pillow and NumPy. The waterfront loop is pre-rendered from the illustration. Run `python3 scripts/build_harbour_loop.py assets/art/waterfront-night.webp assets/film/harbour-night-wide.mp4 --width 1920` (or use 1280 for the mobile edition). This tool uses NumPy, OpenCV, Pillow and FFmpeg. Viewing the website needs only Python 3 and a browser.

The two future D3 mounts are `coverage` and `gross-net`. The existing prediction and receipt interactions already work at those stops.

Ken Chen, Connie Guo and Jacob Zhou · CSC316 · University of Toronto
