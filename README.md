# TideMark — NSW Coastal Sun, Tide & Sky Observatory

**TideMark** is a 100% static, browser-native **Open Agentic Website** (MVP Profile 0.3, Origin B) paired with **Glasswing** (`https://glasswing-web.vercel.app`).

- **In-browser astronomical physics**: NOAA solar declination, equation of time, elevation arc, sunrise/sunset, civil twilight, and exact photography golden-hour windows (`-4°` to `+6°`).
- **Harmonic coastal tide estimator**: Semi-diurnal `M2/S2/K1` lunar tide curve with high/low extrema and dawn mudflat exposure.
- **Live Open-Meteo weather**: Free, zero-key, CORS-enabled hourly cloud cover, wind speed, and temperature.
- **Reusable cross-origin bridge**: Shares `get_sky_window` and `list_stations` (`effect: "read"`, `callerOrigins: ["*"]`) for **Glasswing** or any outdoor/photography Open Agentic Website.

## License
MIT (browser runtime in `runtime/` is Apache-2.0 from Cognizant AI Labs `agentic-web`).
