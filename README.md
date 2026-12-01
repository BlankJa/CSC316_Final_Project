# City X-ray

CSC316 final project, University of Toronto. Created by Ken Chen, Connie Guo and Jacob Zhou.

## Run the project

You need **Python 3** and a current browser with H.264 video support. The ZIP includes the data, JavaScript libraries, fonts, audio and films. The local server uses only Python’s standard library.

1. Extract the entire ZIP. Open a terminal in the folder that contains this README, `index.html` and the `scripts` folder.
2. Run the command for your system.

   **macOS or Linux**

   ```sh
   python3 scripts/serve_local.py
   ```

   **Windows**

   ```powershell
   py scripts/serve_local.py
   ```

3. The launcher opens the site in your browser. If it doesn’t open automatically, copy the full `http://127.0.0.1:…/` address printed in the terminal, including the port. Keep the terminal open while viewing. Press **Ctrl+C** there to stop the server.

On macOS, double-clicking `Open_City_Xray.command` in the extracted folder also starts the server.

## Check that it’s working

The opening screen shows the Toronto waterfront and asks **“Where does the city’s money go?”** Scroll to follow the story, or use **Scenes** to jump to a chapter. For a quick check that the charts loaded, choose **Which doors stay open?** and select **Friday, 6 p.m.** The chart should show **37 of 100** branches scheduled open. Select **Sound off** in the top bar to enable audio.

## About City X-ray

Toronto has 100 public library branches. If you finish work at six on Friday, which doors are still open? We built City X-ray for Toronto residents who want to connect a number in the city budget to a place they use. The nine-scene walk starts on the waterfront, stops at Fort York, follows the 509 streetcar along Queens Quay on the way to City Hall, and takes readers inside Toronto Reference Library. It returns to Fort York in time to check the hours on the door.

At City Hall, the library accounts for $2.75 of every $100 in the combined 2025 approved gross operating budgets of eight selected services. The next question is how residents share the branches that budget supports. Higher-income neighbourhoods have the most physical branches per 10,000 residents. Count just the branches scheduled to be open at 6 p.m. on Friday, and the lower-income group leads. Readers can change the weekday to see how much that finding depends on when they visit.

### What to try on the walk

- **Guess the coverage.** At Fort York, decide which neighbourhood counts the branch. Then estimate how many of Toronto’s 158 neighbourhoods have no branch inside their boundaries. The closing X-ray brings your guess back alongside the answer.
- **Open the budget ledger.** Choose **Salaries** to see two things at once. Each tile’s area shows a service’s total budget, and its hatched portion shows the share allocated to salaries. Select a service to see the itemized expenses.
- **Look up your neighbourhood.** In the closing scene, choose **Find my neighbourhood**, select a neighbourhood, then choose **Compare this income group**. The linked chart shows how many branches the whole group has per 10,000 residents. Residents can also use branches across a neighbourhood boundary.

## Libraries and data

- The website uses [D3.js 7.9.0](assets/vendor/d3.v7.min.js) for the interactive charts. The story also uses native JavaScript modules, SVG, Canvas 2D, HTML video and the Web Audio API.
- Rebuilding the data requires Python 3 and **openpyxl 3.1.5**. The [data dictionary](data/README.md) covers the field definitions, sources, download links for the original input files and the commands to regenerate all six data files.
- The [archived production notes](https://github.com/BlankJa/CSC316_Final_Project/blob/a2abd6a80aea0444e0f2397f5b4fab4c70c5215b/README.md#edit-and-rebuild) list the source clips, tools and commands used to produce the included films.
