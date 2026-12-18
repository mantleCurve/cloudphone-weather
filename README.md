# Weather — Cloud Phone widget

Weather widget for Cloud Phone. Target device: Nokia 3210 4G (2.4", 240×320 QVGA). It also scales down to 128×160.
Data comes from [Open-Meteo](https://open-meteo.com), which needs no API key and no backend.

## Controls
| Key | Action |
|---|---|
| OK (Enter) | Search / add a city / select |
| Up / Down | Scroll the forecast or move through lists |
| Left / Right | Switch between saved cities |
| 1–9 | Jump to saved city N |
| Left soft key | Options: Add city, Refresh, Remove, °C/°F, city list |
| Right soft key | Back, or Exit from the home screen |

## Files
- `index.html`, `style.css`, `app.js`: the widget (static, about 20 KB)
- `icons/icon-80.png`, `icons/icon-512.png`: icons for submission

## Publish
1. Host the folder on any static HTTPS host (GitHub Pages, Netlify, Cloudflare Pages, Vercel).
2. Go to https://www.cloudphone.tech/my/widget/create and enter:
   - **Name:** Weather
   - **URL:** your HTTPS URL
   - **Icon:** `icons/icon-80.png` (or `icon-512.png` if the form asks for 512)
3. Test on the phone or the Cloud Phone simulator.

## Local test
```
python3 -m http.server 8000   # open http://localhost:8000, resize to 240x320
```
Backspace acts as the right soft key and Escape as the left soft key.
