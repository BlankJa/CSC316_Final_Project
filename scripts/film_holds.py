"""Render the reading stills from the local edit."""
import subprocess


def render_holds(ffmpeg, folder, stops, mobile):
    label = "mobile" if mobile else "wide"
    reel = folder / ("toronto-journey-mobile.mp4" if mobile else "toronto-journey.mp4")
    common = [str(ffmpeg), "-nostdin", "-hide_banner", "-loglevel", "error", "-y"]
    stills = folder / "stills"
    stills.mkdir(exist_ok=True)
    for stop in stops:
        size = "580:-2" if mobile else "1280:-2"
        target = stills / f"{stop['id']}-{label}.webp"
        subprocess.run(common + ["-ss", str(stop["time"]), "-i", str(reel),
                       "-frames:v", "1", "-vf", "scale="+size, "-c:v", "libwebp",
                       "-quality", "80", "-threads", "1", str(target)], check=True)
