# City X-ray

CSC316 final project, University of Toronto. Created by Ken Chen, Connie Guo and Jacob Zhou.

Toronto has 100 physical library branches. If you finish work at six on Friday, which ones could you still visit? This interactive story follows the Fort York branch to City Hall’s budget, into Toronto Reference Library and back to Fort York. Readers compare branch locations, the populations of the neighbourhoods that share them and posted opening hours.

GitHub Pages has not yet been enabled for this repository. The instructions below launch the local version.

## Run the submitted project

1. Extract the entire ZIP. Open a terminal in the folder containing `index.html`, `scripts/`, `data/` and `assets/`.
2. Start the included server with Python 3. On macOS or Linux, run `python3 scripts/serve_local.py`. On Windows, run `py scripts/serve_local.py`. On macOS you can also double-click **Open_City_Xray.command**.
3. The server opens the story in your default browser and prints its local address. If a tab does not open, paste that address into a current browser with H.264 video support. Keep the terminal open while viewing and press Ctrl+C to stop.

The server serves the chart data over HTTP and supports byte-range requests for seeking through the film. Fonts, D3, data, audio and both film orientations ship with the project. The local preview works offline after extraction.

## Libraries and tools

| Task | Software used |
| --- | --- |
| View the story | Python 3 standard library for the local server. The browser runs the included [D3 v7.9.0](assets/vendor/d3.v7.min.js) and native JavaScript modules. The charts use HTML and SVG, the magnifier and route overlay use Canvas 2D, and sound uses the Web Audio API. |
| Rebuild the five cleaned CSVs (optional) | Python 3 and openpyxl 3.1.5, with the original budget, branch and census snapshots. The [data dictionary and rebuild instructions](data/README.md) give the input filenames, commands, field definitions and units. |
| Rebuild the films (optional) | FFmpeg, NumPy and Pillow for the documentary edits, plus OpenCV for the harbour loop. The finished films are included for playback. |

## Three interactions to try

1. **Inspect a budget.** In **Scenes → The $100 receipt**, open the full ledger and choose **Salaries** in the spending lens. Each tile keeps its area for the service’s total budget. The hatched area shows the share budgeted for salaries. Select a service to see its itemized expenses.
2. **Compare a weekday evening.** In **Which doors stay open?**, move Friday’s clock from 4 p.m. to 6 p.m. The citywide count drops from 93 to 37 scheduled branches. Switch to Thursday at 6 p.m. and compare which income group has the most open branches per 10,000 residents.
3. **Follow one neighbourhood across two views.** In **Your neighbourhood**, select **Find my neighbourhood**, choose **Harbourfront-CityPlace**, then **Compare this income group**. The population chart opens with the middle-income group selected. Its rate describes the whole group, while the lookup gives the individual neighbourhood’s branch count.

## Explore the nine scenes

Scroll or swipe once to travel to the next reading stop at the film’s original speed. The picture eases into motion and slows before landing. A sustained, fast swipe advances one extra reading stop. Drag the bottom track or choose a destination from **Scenes** to go directly to a particular shot. Reduced-motion mode shows still frames. Sound starts off. The sound button enables the score and ambience, including the 509 streetcar field recording. Music and effects have separate controls in **Scenes**.

| Scene | What to try | Implementation |
| --- | --- | --- |
| 1 · Toronto Harbour | Move the magnifier across the illustrated skyline. **Explore the skyline** visits the same three windows by touch or keyboard. | [opening-optic.js](js/opening-optic.js) |
| 2–3 · Fort York and the boundary count | Mark which neighbourhood counts the branch at 190 Fort York Boulevard. Estimate how many of Toronto’s 158 neighbourhoods contain no physical branch, or skip to the reveal. Each dot represents one neighbourhood. | [local-story.js](js/local-story.js), [prediction.js](js/prediction.js) |
| 4–5 · The 509 and the budget ledger | At City Hall, compare eight services in the 2025 approved gross operating budget. Toronto Public Library receives $2.75 of every $100 across those services. Choose a spending category to see its share across services, or open a service’s tile to read its expense breakdown. | [insets.js](js/insets.js), [treemap.js](js/charts/treemap.js) |
| 6 · Inside Toronto Reference Library | Follow the camera from City Hall into the library at 789 Yonge Street. As you walk from the atrium to the shelves, consider how many people share one branch. | [index.html](index.html), [film.js](js/film.js) |
| 7 · How many people share the branches? | Compare branch counts with branches per 10,000 residents. The lower-income group has 35 branches and the higher-income group 34. With population included, the higher-income group has the larger rate. Select a group to inspect its denominator. | [insets.js](js/insets.js), [libraryRates.js](js/charts/libraryRates.js) |
| 8 · Back at Fort York after work | Move the clock from Friday at 4 p.m. to 6 p.m. The citywide count drops from 93 scheduled branches to 37. At 6 p.m. the lower-income group has more scheduled branches per 10,000 residents than the higher-income group. Try another weekday or move the 15-minute slider through 8:30 p.m. | [branchHours.js](js/charts/branchHours.js), [local-story.js](js/local-story.js) |
| 9 · Back at the waterfront | Inspect or reveal all three headlines about boundaries, branches per resident and Friday evening schedules. **Find my neighbourhood** shows the local branch count and links to its income group in the population comparison. | [lens.js](js/charts/lens.js), [local-story.js](js/local-story.js) |

**Optional budget comparison.** From the budget ledger, select **Compare gross and net budgets** to compare the eight services by gross expenditure, the revenue offset and net expenditure. Select a service to inspect its revenue sources or open its expense receipt. On the two-service scratch card, remove the striped revenue layer or use the reveal button to see why Toronto Public Library overtakes Children’s Services after expected revenue is deducted. [grossNet.js](js/charts/grossNet.js) · [budgetScratch.js](js/charts/budgetScratch.js)

## Data and sources

The budget charts cover eight selected services. Every $100 receipt uses their combined approved gross budget of $9.766 billion. Library comparisons use an October 2026 branch inventory, 2021 Census population and 2020 median household income. A branch across a neighbourhood boundary may be the closest one. The hours chart describes the regular schedule printed in that snapshot. Check the branch’s own listing before a visit.

File schemas, source links, snapshot dates and commands for rebuilding the five CSVs with Python 3 and **openpyxl 3.1.5** are in the [data README](data/README.md). In the site, **Scenes → Data, photography & credits** identifies locations, source media and licences.

## Edit and rebuild

| Path | Responsibility |
| --- | --- |
| `index.html`, `css/` | Scene copy, controls, chart styles and responsive framing |
| `js/main.js`, `js/film.js`, `js/reel-player.js`, `js/scroll-landing.js` | Scroll transport, forward/reverse film, reading stops and reduced-motion stills |
| `js/harbour.js`, `js/motion.js`, `js/route-geometry.js` | Harbour framing, neighbourhood boundaries and the 509 route overlay |
| `js/labs.js`, `js/field-notes.js` | Chart mounting, receipts and supporting notes |
| `js/audio.js`, `assets/audio/` | Score, ambience and interaction sounds |
| `assets/art/`, `assets/film/`, `assets/photos/` | Editable harbour illustration, shipped playback media, source credits and photographs |

The site plays the finished films in `assets/film/`. To rebuild the archived documentary masters from their source clips, run the following commands from a Git clone of the repository. They open a separate checkout of the revision containing the source footage and matching edit scripts. [Production archive at 7a03248](https://github.com/BlankJa/CSC316_Final_Project/tree/7a032482eaeec7872046f1f200ff90a4484f595b)

```sh
git worktree add --detach ../city-xray-film-archive 7a03248
cd ../city-xray-film-archive
python3 scripts/build_story_film.py
python3 scripts/build_motion_editions.py
```

These commands rebuild the archive’s landscape and portrait masters and 48 fps forward/reverse editions. They require Python 3, Pillow, NumPy and FFmpeg with libx264 and the `minterpolate` filter. The current site distributes compressed playback copies. The separate harbour loop can be rebuilt in the current checkout with `python3 scripts/build_harbour_loop.py assets/art/waterfront-night.webp assets/film/harbour-night-wide.mp4 --width 1920`. That script also uses OpenCV. For the smaller edition use `harbour-night-mobile.mp4` as the output filename under `assets/film/` and a width of 1280.
