# Legendary Creature cinematic theme backdrops

All nine color themes have a 5.04-second animated backdrop template in
`public/vfx/cutscenes/themes/` (640 × 360, 24 fps, muted H.264).

The templates use peripheral elemental motifs and a dark center so the
character remains readable. They are **composited offline** into each
creature's video: desktop 1280 × 720 and mobile 640 × 360. This keeps the
existing one-video playback budget, avoids additional runtime drawing,
and preserves the existing 3D pause/resume and fallback policy. Templates
are not fetched during game playback. The foreground and atmosphere fade
together without a paused final frame.

Theme order: RED, BLUE, GRAY, GREEN, WHITE, BLACK, YELLOW, MULTI, COLORLESS.
Existing red and blue clips use the updated baked theme. Pending colors
use the corresponding template when their own cinematics are integrated.

To regenerate an individual template offline, install Python Pillow/NumPy
and FFmpeg and run:
```sh
python scripts/vfx/renderCreatureTheme.py GRAY public/vfx/cutscenes/themes/gray.mp4
```
This is an authoring tool, not a runtime dependency.
