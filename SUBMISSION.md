# Whiteout: submission kit

One project, three hackathons. Each one gets its own write-up angle, matched to how it is judged.

| | Hackstead: Winterfest | Arbiter Hacks (General Track) | GenHacks (AI / Agentic track) |
|---|---|---|---|
| Due | Dec 20, 5:00 PM ET | Dec 21, 12:00 AM ET (Saturday night) | Dec 26, 5:00 PM ET |
| Video | 3 to 5 min | 2 to 3 min | up to 3 min |
| Needs | Repo + live link + video + "what I wrote vs tools" | Public repo + video + description | Repo + video + track + all members |
| Lead with | The three roles and the human story | Technical depth, tests, offline proof | Multi-agent handoffs and Safety veto |

Open item: Hackstead's page says "Team required" but also invites solo entries. Confirm with the organizers, or add your 18-year-old teammate.

---

## Shared basics

**Name:** Whiteout
**Tagline:** The winter storm agent that keeps working when the grid doesn't.
**Built with:** TypeScript, React 19, Vite, vite-plugin-pwa (service worker), WebLLM + WebGPU (Qwen2.5 0.5B on device), Open-Meteo, National Weather Service API, qrcode-generator, Playwright, Node test runner.

---

## Hackstead: Winterfest write-up

### Inspiration
On December 23, 2022, Northeast Ohio went from 39°F to 5°F in six hours. Roads iced over at once, gusts hit 55 mph, and the power went out across the region. The most dangerous hours came after the storm hit: houses going cold, oxygen machines running on batteries, and neighbors nobody had heard from. Most storm apps stop working at exactly that moment, because they need the internet.

### What it does
Whiteout helps people **prepare for, manage and respond to** a winter emergency. It has one screen for each of the three groups in the theme:
- **Households (prepare):** a personal plan in deadline order ("Be home by 2:00 AM"), a furnace-out clock that shows when the pipes freeze and when the house becomes dangerous for people, and Ask Whiteout for questions like "Can I run the oven for heat?" (the answer is no, and it explains why).
- **Neighbors (manage):** a block captain's check-in list. If someone older, sick or caring for a baby goes quiet for 3 hours, they move to the top. One text message carries a household's full status.
- **First responders (respond):** every household ranked by hours until someone gets hurt, with the reasons shown, plus a silence map of the blocks nobody has heard from.

When the power goes out, Whiteout switches to a black battery-saving screen and keeps working with no internet at all. If you're stranded on the road, a "stuck in my car" mode walks you through staying alive, runs an engine timer, and texts your location for help. In the replay, the real National Weather Service warnings from 2022 appear at the hour they were issued.

### How we built it
React and TypeScript, built as an installable offline web app. The storm math (wind chill, flash freezes, Newton's law of cooling for the house) is written in plain TypeScript with 97 unit tests. A safety agent built on CDC and National Weather Service rules reviews every answer. A small AI model runs right on the phone and is only allowed to reword answers that are already approved.

### What I wrote vs. tools I used
All of the app's code was written during the hackathon (see the commit history). Libraries: React, Vite, vite-plugin-pwa, WebLLM, qrcode-generator, IBM Plex fonts. Data: Open-Meteo, the National Weather Service. I used Claude Code as an AI coding assistant.

### Challenges
- Making AI safe enough for an emergency. The solution was to stop letting the AI decide anything. It only helps understand oddly worded questions and offers simpler wording under the exact answer, and any change to a number throws its version away. In testing, the small model once kept every number but changed the advice, so the exact answer now always comes first.
- Fitting a household's whole status into one 160-character text that survives copy and paste.

### What I learned
In a disaster, silence is a signal. The people who need help most are often the ones who can't ask for it.

### What's next
A pilot with a Cleveland-area block club and community emergency response team, Spanish translation, and responder door-knock routing.

---

## Arbiter Hacks (General Track) write-up

**What it does.** Whiteout is an offline-first winter storm agent. It replays the real Dec 23, 2022 Ohio blizzard hour by hour, or runs on the live forecast, and serves households, block captains and responders from one data model.

**Technical execution (35%).**
- A deterministic core in pure TypeScript: the NWS wind chill formula (verified against the NWS chart), flash-freeze and whiteout detection, the last safe travel hour, and a furnace-out forecast that integrates Newton's law of cooling against the hourly outdoor forecast.
- **97 unit tests**, including 500 randomized round trips of the SMS packet codec, and **167 of 167 safety evals** that re-run live in the browser.
- An injected clock and data source make everything deterministic. The replay, the tests and the evals share one code path.
- A PWA with a precached service worker. An automated Playwright check cuts the network, reloads, and asserts that the plan, the agent and the responder board still work.

**Innovation (25%).**
- The **Whiteout Packet**: a household's status in at most 160 GSM-7 characters with a checksum. It travels by SMS, QR code or paper.
- **Silence as risk**: triage ranks households by hours to harm and escalates vulnerable households that have gone quiet.
- An **on-device LLM with a number guard**: Qwen2.5 0.5B runs on WebGPU in the browser. It routes free-form questions and offers simpler wording under the approved answer. Any changed or invented number rejects its output.

**Completeness and polish (25%).** Four working roles, live and replay modes, power-out mode, a printable fridge plan, phone layout, keyboard-accessible timeline, reduced-motion support.

**What's next.** Real IEM archived warning polygons in the replay, responder route optimization, and a field pilot.

---

## GenHacks (AI, Agentic Systems, Cybersecurity and Dev Tools track) write-up

**What it does.** Whiteout is a multi-agent system for winter storms that keeps running on the device when the power and internet go out.

**The agents, with every handoff visible on screen:**
1. **Dispatcher** routes the question.
2. **Forecaster** calls the hazard tools: flash freeze, whiteout, frostbite and the last safe travel hour.
3. **Planner** builds the plan and the furnace-out forecast.
4. **Safety (Guardian)** reviews the question *and* the answer against hard rules from the CDC, NWS and Ready.gov, and can approve, change or block. It ran first on "Can I run the oven for heat?" and blocked it before any planning happened.
5. **Relay and Triage** turn SMS packets into a ranked responder board.

**Agentic design decisions:**
- Tools own the facts, so the agents can't make up a number.
- The LLM runs on the device (WebLLM, Qwen2.5 0.5B, WebGPU, about 300 MB downloaded once). It routes free-form questions the keyword router can't place, and offers simpler wording under the exact answer. A number guard rejects any rewrite that changes or invents a number, and the Guardian reviews the rewrite again. The exact, tool-built answer is always the one shown first.
- Graceful degradation: online, then on-device, then SMS, then paper. With no model at all, the answers keep the same substance.

**Proof:** 167 of 167 Guardian evals, 97 unit tests, and an automated offline test.

---

## Demo video script (2:30 core; add the architecture section for Hackstead's 3 to 5 minutes)

| Time | On screen | Voiceover |
|---|---|---|
| 0:00 | Black. White text: "Dec 23, 2022. Northeast Ohio. 39°F at 2 AM. 5°F by 8 AM." | "In 2022, the storm itself wasn't the most dangerous part. The flash freeze was, and the hours after the power went out." |
| 0:12 | App opens. REPLAY badge on Thu Dec 22, 6:00 PM. "Be home by 2:00 AM." | "This is Whiteout, running on the real weather data from that night." |
| 0:25 | Press play. Timeline scrubs, the temperature line collapses, snow thickens. | "It finds the flash freeze, the whiteout hours and the last safe hour to drive." |
| 0:40 | Ask "Can I drive to the store?" The trace shows four agents. | "Four agents hand off, and every number comes from a tested tool." |
| 0:55 | Ask "Can I run the oven for heat?" The Safety agent blocks it, citing the CDC. | "And a safety agent can say no." |
| 1:05 | Click "Cut the power." The screen goes black, the ladder drops to On-device, the network panel shows 0 requests. | "When the power and internet go out, Whiteout keeps working on the phone." |
| 1:20 | Furnace-out clock. | "If your heat fails, it tells you when your pipes freeze and when the house gets dangerous for people." |
| 1:35 | My Block: Rosa, 78, oxygen battery almost empty. Mr. Okafor silent for 15 hours, pulsing. | "Silence counts as a warning. The neighbors nobody has heard from move to the top." |
| 1:50 | Whiteout Packet text plus QR code. | "A household's whole status fits in one text message, and it moves by SMS, QR code or paper." |
| 2:00 | Responders board: "Overdue", Rosa "12 min", silence map with dark blocks. | "Responders see who to reach first, ranked by hours until someone gets hurt." |
| 2:15 | Safety page: 167/167. Tests: 76 pass. | "Eighty-three of eighty-three safety checks. Seventy-six tests. Built to work when nothing else does." |
| 2:25 | Logo. "Whiteout." | "Whiteout. When the grid goes down, it doesn't." |

Hackstead add-on (1:00 to 2:00): walk the architecture diagram, the packet format, the number guard, and the offline test.
