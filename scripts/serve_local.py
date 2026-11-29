"""Serve City X-ray on loopback with byte ranges for its scrollable film."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import sys
from threading import Thread
from urllib.parse import urlsplit
import webbrowser


class ProjectFiles(SimpleHTTPRequestHandler):
    def log_request(self, code="-", size="-"):
        if isinstance(code, int) and code >= 400:
            super().log_request(code, size)

    def end_headers(self):
        # Revalidate local source edits when the preview tab is reloaded.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def send_head(self):
        self.remaining = None
        if not urlsplit(self.path).path.lower().endswith(".mp4"):
            return super().send_head()
        file = Path(self.translate_path(self.path))
        if not file.is_file():
            self.send_error(404)
            return None
        source = file.open("rb")
        size = file.stat().st_size
        interval = self.headers.get("Range")
        start, end = 0, size - 1
        if interval:
            match = re.fullmatch(r"bytes=(\d*)-(\d*)", interval.strip())
            if match and any(match.groups()):
                first, last = match.groups()
                if first:
                    start = int(first)
                    end = min(int(last), end) if last else end
                else:
                    start = max(0, size - int(last))
            else:
                start = size
            if not 0 <= start <= end < size:
                source.close()
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return None
        self.send_response(206 if interval else 200)
        self.send_header("Content-Type", "video/mp4")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        if interval:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        source.seek(start)
        self.remaining = end - start + 1
        return source

    def copyfile(self, source, output):
        try:
            if self.remaining is None:
                return super().copyfile(source, output)
            while self.remaining:
                chunk = source.read(min(self.remaining, 128 * 1024))
                if not chunk:
                    break
                output.write(chunk)
                self.remaining -= len(chunk)
        except (ConnectionResetError, BrokenPipeError):
            pass  # Browsers can cancel a byte range as the reader seeks.


def open_browser(url):
    try:
        if webbrowser.open_new_tab(url):
            return
    except (OSError, webbrowser.Error):
        pass
    print("Open the address above in your browser.", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=0, help="Optional fixed local port")
    parser.add_argument("--no-browser", action="store_true", help="Keep the current browser tab")
    options = parser.parse_args()
    project = Path(__file__).resolve().parents[1]
    if not (project / "index.html").is_file():
        print("The project’s index.html is missing. Keep the launcher with its project folder.", file=sys.stderr)
        return 1
    handler = partial(ProjectFiles, directory=str(project))
    try:
        with ThreadingHTTPServer(("127.0.0.1", options.port), handler) as server:
            url = "http://127.0.0.1:{}/".format(server.server_port)
            print("City X-ray\n\nOpen this address in your browser:\n  {}\n".format(url), flush=True)
            print("Keep this Terminal window open while exploring. Press Control-C here to stop.\n", flush=True)
            if not options.no_browser:
                Thread(target=open_browser, args=(url,), daemon=True).start()
            server.serve_forever()
    except KeyboardInterrupt:
        print("\nCity X-ray stopped.")
    except OSError as error:
        print("Could not start the local site: {}".format(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
