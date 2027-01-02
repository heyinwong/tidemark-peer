# TideMark — NSW Coastal Sun, Tide & Sky Observatory

TideMark is a static, browser-native Open Agentic Website (MVP Profile 0.3, Origin B) paired with [Glasswing](https://glasswing-web.vercel.app/).

Live site: https://tidemark-sky.vercel.app

## What it provides

- In-browser NOAA solar physics: solar declination, equation of time, elevation arc, sunrise/sunset, civil twilight, and golden-hour windows (`-4°` to `+6°`).
- Harmonic coastal tide model: semi-diurnal `M2/S2/K1` lunar tide curve with high/low extrema and dawn mudflat exposure.
- Live Open-Meteo weather: zero-key, CORS-enabled hourly cloud cover, wind speed, and temperature.
- Cross-origin read bridge: exposes `get_sky_window` and `list_stations` (`effect: "read"`, `callerOrigins: ["*"]`) for Glasswing or other outdoor Open Agentic Websites.

## License

MIT (browser runtime in `runtime/` is Apache-2.0 from Cognizant AI Labs `agentic-web`).
