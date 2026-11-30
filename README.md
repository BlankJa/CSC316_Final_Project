# City X-ray

An interactive story about Toronto’s library budget and which branches are open after work. CSC316, University of Toronto. Ken Chen, Connie Guo and Jacob Zhou.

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

## Libraries and data

- The website uses [D3.js 7.9.0](assets/vendor/d3.v7.min.js) for the interactive charts. The story also uses native JavaScript modules, SVG, Canvas 2D, HTML video and the Web Audio API.
- Rebuilding the data requires Python 3 and **openpyxl 3.1.5**. The [data dictionary](data/README.md) covers the field definitions, sources, original input files and commands to regenerate the five CSVs.
- The [archived production notes](https://github.com/BlankJa/CSC316_Final_Project/blob/a2abd6a80aea0444e0f2397f5b4fab4c70c5215b/README.md#edit-and-rebuild) list the source clips, tools and commands used to produce the included films.
