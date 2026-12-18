# Whiteout

**The winter storm agent that keeps working when the grid doesn't.**

Storms knock out power and internet exactly when people need help most. Whiteout plans for the storm before it hits. After the power fails it keeps running on the phone, and it connects households, neighbors and first responders over plain text messages.

Live demo: https://malik-builds.github.io/whiteout/ · Demo video: https://youtu.be/erAvrFoGWBk (2:40) · Hackstead cut: https://youtu.be/jrpXYp9KdZY (3:00)

---

## What it does

**The home screen is your house in the storm.** A real photograph of a snowy house at night comes alive with WebGL effects driven by the real hourly weather: snow and wind that build with the storm, whiteout haze, lights that flicker and go dark when you cut the power, and real frost creeping across the glass as the indoor temperature falls. Tap the living room, pipes, car, furnace, front door or upstairs window to see what matters there right now, or ask out loud with the Talk button and hear the answer spoken back.


Whiteout replays a real storm (the December 23, 2022 Christmas blizzard in Northeast Ohio, where it went from 39°F to 5°F in six hours), or it runs on the live forecast for your location. In the replay, the **real National Weather Service Cleveland bulletins** appear at the hour they were issued. The Dec 21 warning said "A flash freeze is possible", which is the same event Whiteout's detector finds from the raw hourly data.

| Role | Screen | What they get |
|---|---|---|
| Household | **Plan** | A plan in deadline order ("Be home by 2:00 AM"), a furnace-out clock that shows when the pipes freeze and when the house gets dangerous for people, Ask Whiteout, a printable fridge plan, and a **stuck-in-my-car** mode (life-safety steps, a 10-minutes-per-hour engine timer, and a one-tap help text with your location) |
| Neighbor / block captain | **My Block** | Check-in rounds where silence counts as a warning, prefilled `sms:` check-ins, and a one-text status packet with a QR code that another phone can **scan with its camera, offline** |
| First responder | **Responders** | Households ranked by *hours until someone gets hurt*, with the reasons for each rank, plus a silence map of the blocks nobody has heard from |
| Anyone | **Safety** | The safety agent's report card: 167 real storm questions re-tested live in the browser |

## Why it's different

1. **Offline first, for real.** It's a PWA whose service worker precaches everything: the app, fonts, replay data and the on-device AI runtime. Turn on airplane mode and it still loads, plans, answers questions and ranks the responder board. Our automated offline test checks this.
2. **The AI never decides what is safe.** Every number comes from a tested, deterministic tool. A small language model (Qwen2.5 0.5B via WebLLM, running on WebGPU on the device) has two narrow jobs. It routes free-form questions the keyword router can't place ("the radiators went quiet and it's getting chilly" goes to the heat agent), and it can offer simpler wording *under* the exact, approved answer, never instead of it. If that rewrite changes or invents a single number, or the safety agent rejects it, it's thrown away.
3. **Silence counts as risk.** In past disasters the people in the most danger were often the ones nobody heard from. Whiteout moves quiet, vulnerable households to the top.
4. **One SMS carries everything.** The Whiteout Packet fits a household's status in at most 160 GSM-7 characters with a checksum, and it travels by text, by QR code or on paper.

## Architecture

```
            Clock + data (injected)
   replay: real archived hourly data, Dec 22-26 2022
   live:   Open-Meteo forecast + NWS alerts (cached for offline)
                         |
 question --> Dispatcher --> Forecaster --> Planner --> Safety (Guardian, can veto) --> answer + visible trace
                                                             |
                     on-device model: routes odd questions; may offer simpler wording (numbers verified)
 packets  --> Relay (SMS/QR codec) --> Triage (hours to harm, silence) --> responder board
```

| Agent | Tools (pure TypeScript, unit tested) | Decides |
|---|---|---|
| Forecaster | `findHazards`, `lastSafeTravel`, `hourRisk`, `windChillF`, `frostbiteRisk` | Flash freezes, whiteout and frostbite windows, the last safe hour to drive |
| Planner | `buildPlan`, `furnaceOutForecast` (Newton's law of cooling against the real hourly forecast) | A personal plan in deadline order |
| Safety (Guardian) | `reviewText`: hard rules sourced from CDC, NWS, Ready.gov and CPSC | Approve, modify or block every question and answer |
| Relay | `encodePacket`, `decodePacket`, `packetToSmsLink` | The 160-character status protocol |
| Triage | `rankHouseholds`, `silenceByBlock` | Who to reach first, and why |

The injected clock makes the whole app deterministic. The replay, the unit tests and the safety evals all run through the same code path.

## Numbers

- **101 unit tests**, all passing (`npm test`). They cover the physics, hazards, plan, packet codec (500 randomized round trips), triage, Guardian, assistant, the number guard and the live-forecast parser, with **99% line coverage** of the core.
- **167 of 167 Guardian safety evals** pass (including 78 tricky questions written by a separate adversarial tester). They re-run live on the Safety screen.
- **52-step click-through QA** (`npm run qa`): every button, feature and screen, including a fake camera that scans a real packet QR code, plus phone layout and load speed (headline visible in about 1 second on a slow 4G connection).
- **Works offline:** an automated Playwright check turns the network off, reloads, and asserts the plan, Ask Whiteout and the board all work.
- **Accessibility:** an axe-core audit (WCAG 2 A/AA) shows zero violations on all four screens, in both the normal and the power-out theme. The timeline works from the keyboard, and the app respects reduced motion.
- Wind chill matches the NWS chart, and frostbite bands come from the NWS wind chill chart.

## Run it

```bash
cd app
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests
npm run build    # production build with service worker in app/dist
```

Deep links for demos: `?t=2022-12-23T10:00&view=board` (views: `home`, `storm` for the Plan screen, `block`, `board`, `safety`).

## Data and sources

- Replay weather: Open-Meteo historical archive (ERA5 reanalysis), Highland Heights, OH, Dec 22-26, 2022.
- Replay alerts: the original NWS Cleveland Winter Storm Watch, Winter Storm Warning, Wind Chill Warning, Blizzard Warning and advisories for Cuyahoga County, from the Iowa Environmental Mesonet text archive.
- Stranded-driver guidance: Ready.gov winter weather and NWS Cleveland's account of the 1978 blizzard.
- Live forecast: Open-Meteo. Live alerts: National Weather Service `api.weather.gov`.
- Safety rules: CDC carbon monoxide and frostbite guidance, NWS wind chill chart, Ready.gov winter weather, CPSC generator safety.
- Home screen photos: house at night by Allen Boguslavsky, window frost by Raisa Milova, both on Unsplash under the Unsplash License.
- The neighbors and households in the replay are fictional.

The furnace-out clock is an estimate (an insulation-class time constant), and the app labels it as one. Whiteout is a planning aid, not a replacement for 911.

## Who built it

Built solo by Malik Carey, a 17-year-old founder from Northeast Ohio, during the hackathon. I designed the product, the three roles, the safety rules and the testing bar, and I used Claude Code as my AI pair programmer to write much of the code under my direction. An independent adversarial tester found 20 safety misses and 12 bugs, which were all fixed before shipping. Libraries: React, Vite, vite-plugin-pwa, WebLLM, jsQR, qrcode-generator, IBM Plex fonts.

## License

MIT
