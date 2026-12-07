# Demo video source

Animated scenes in `scene.html` (Dawn design), rendered frame by frame with `node snap.js` (Playwright, 24 fps, 720x720) into `frames/`.
Music: `python3 music.py` synthesises `music.wav` (120 BPM, numpy only, no samples, royalty free).
Encode:

    ffmpeg -framerate 24 -i frames/f%04d.png -i music.wav -c:v libx264 -preset veryslow -crf 30 -pix_fmt yuv420p -tune animation -c:a aac -b:a 80k -shortest -movflags +faststart ../public/demo.mp4

Fonts: Young Serif and Instrument Sans (SIL OFL), from Google Fonts.
