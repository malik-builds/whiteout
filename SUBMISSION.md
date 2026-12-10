# Whiteout: submission kit

One project, three hackathons. Each one gets its own write-up angle, matched to how it is judged. Copy each section straight into Devpost.

| | Hackstead: Winterfest | Arbiter Hacks (General Track) | GenHacks (AI / Agentic track) |
|---|---|---|---|
| Due | Dec 20, 5:00 PM ET | Dec 21, 12:00 AM ET (Saturday night) | Dec 26, 5:00 PM ET |
| Video | 3 to 5 min (extended cut, 3:55) | 2 to 3 min (main cut, 2:46) | up to 3 min (main cut, 2:46) |
| Needs | Repo + live link + video + "what I made vs tools" | Public repo + video + description | Repo + video + track + all members |
| Lead with | The three roles and the human story | Technical depth, tests, offline proof | Multi-agent handoffs and the safety veto |

Hackstead's official rules allow teams of 1 to 4, so a solo entry is fine.

**Links:**
- Live: https://malik-builds.github.io/whiteout/
- Code: https://github.com/malik-builds/whiteout

---

## Shared basics

**Name:** Whiteout
**Tagline:** The winter storm agent that keeps working when the grid doesn't.
**Built with:** TypeScript, React 19, Vite, vite-plugin-pwa (service worker), WebLLM + WebGPU (Qwen2.5 0.5B on device), Open-Meteo, National Weather Service API, Iowa Environmental Mesonet archive, jsQR, qrcode-generator, Playwright, axe-core, Node test runner.

---

## Hackstead: Winterfest write-up

### Inspiration
I'm 17 and a solo founder from Northeast Ohio. On December 23, 2022, my area went from 39°F to 5°F in six hours. Roads iced over at once, gusts hit 55 mph, and the power went out across the region. When I looked into it, the most dangerous hours weren't when the snow fell. They came after, when houses went cold, oxygen machines ran on batteries, and nobody had heard from the neighbor who lives alone. Most storm apps stop working right then, because they need the internet. So I set one rule for this project: **it has to keep working when the grid doesn't.**

### What it does
Whiteout helps people **prepare for, manage and respond to** a winter emergency, with one screen for each group in the theme:
- **Households (prepare):** a personal plan in deadline order ("Be home by 2:00 AM"), a furnace-out clock that shows when the pipes freeze and when the house gets dangerous for people, a printable fridge plan, and Ask Whiteout for questions like "Can I run the oven for heat?" (no, and it tells you why).
- **Neighbors (manage):** a block captain's check-in list where **silence counts as a warning**. If someone older, sick or caring for a baby goes quiet for 3 hours, they move to the top. A household's whole status fits in one text message, or a QR code another phone can scan with no internet.
- **First responders (respond):** every household ranked by hours until someone gets hurt, with the reasons shown, plus a silence map of the blocks nobody has heard from.

When the power goes out, the screen goes black to save battery and everything keeps working offline. If you're stranded on the road, a "stuck in my car" mode walks you through staying alive, runs an engine timer, and gets your location to someone in one tap. The demo replays the real 2022 storm hour by hour, including the actual National Weather Service warnings at the hour they were sent.

### How I built it
I planned the whole product first: the three roles, the offline-first rule, and a safety rule that the AI is never allowed to decide what is safe. Then I built it as an installable offline web app in React and TypeScript. The storm math is real physics in plain TypeScript: the National Weather Service wind chill formula, flash-freeze detection, and Newton's law of cooling for the furnace-out clock. A safety agent built on CDC, National Weather Service and Ready.gov rules checks every question and answer.

I ran it like a real product launch. I set a quality bar of 97 automated tests, a 45-step click-through of every button, an offline test with the internet cut, and an accessibility audit. Then I brought in an independent tester to try to break it. That found 20 dangerous questions the safety agent got wrong and 12 bugs, and I fixed every one before shipping.

### What I made vs. tools I used
**My work:** the idea, the product design, every feature decision, the safety rules, the quality bar, and testing the app myself before shipping. Everything was built during the hackathon (see the commit history).
**Tools:** I used Claude Code as my AI pair programmer to write much of the code, under my direction and checked by the tests I required. Libraries: React, Vite, vite-plugin-pwa, WebLLM, jsQR, qrcode-generator, IBM Plex fonts. Data: Open-Meteo, the National Weather Service, the Iowa Environmental Mesonet archive.

### Challenges
- **Making AI safe enough for an emergency.** In testing, the small on-device model kept every number in an answer but changed the advice. So I changed its job: it can help understand oddly worded questions and offer simpler wording, but the exact, safety-checked answer always comes first, and any change to a number throws its version away.
- **Fitting a household's whole status into one 160-character text** that survives copy, paste and an SMS app splitting it across lines.
- **Getting the safety agent right.** It once read "Do not drive now" as a question and blocked its own good advice. Adversarial testing caught it.

### Accomplishments I'm proud of
- It really works offline: an automated test cuts the internet and the plan, the safety agent and the responder board all keep running.
- 167 of 167 safety checks pass, including 78 trick questions written by an independent tester.
- The National Weather Service's own Dec 21, 2022 bulletin said "A flash freeze is possible." Whiteout finds that same flash freeze on its own from the raw weather data.

### What I learned
In a disaster, silence is a signal. The people who need help most are often the ones who can't ask for it.

### What's next
A pilot with a Cleveland-area block club and community emergency response team, Spanish translation, and door-knock routing for responders.

---

## Arbiter Hacks (General Track) write-up

**What it does.** I built Whiteout, an offline-first winter storm agent. It replays the real Dec 23, 2022 Ohio blizzard hour by hour, or runs on the live forecast, and serves households, block captains and first responders from one data model.

**Technical execution (35%).** I designed the core to be deterministic and provable:
- Pure TypeScript physics: the NWS wind chill formula (verified against the NWS chart), flash-freeze and whiteout detection, the last safe travel hour, and a furnace-out forecast that integrates Newton's law of cooling against the hourly outdoor forecast.
- **97 unit tests with 99% line coverage of the core**, including 500 randomized round trips of the SMS packet codec, and **167 of 167 safety evals** that re-run live in the browser.
- An injected clock and data source, so the replay, the tests and the evals all share one code path.
- A PWA with a precached service worker, plus an automated Playwright test that cuts the network, reloads, and checks that everything still works.
- A **45-step automated click-through** of every button, including a fake camera that scans a real QR code, and an axe-core audit with **zero accessibility violations** in both themes.

**Innovation (25%).**
- **The Whiteout Packet:** a protocol I designed that fits a household's status in at most 160 GSM-7 characters with a checksum. It travels by SMS, QR code or paper.
- **Silence as risk:** triage ranks households by hours to harm, and vulnerable households that go quiet move up.
- **An on-device LLM with a number guard:** Qwen2.5 0.5B runs on WebGPU in the browser. It routes free-form questions and offers simpler wording under the approved answer, and any changed or invented number rejects its output.
- **The real 2022 National Weather Service bulletins** appear in the replay at the hour they were issued.

**Completeness and polish (25%).** Four working roles, live and replay modes, power-out mode, stuck-in-car mode, camera QR scanning, a printable fridge plan, phone layout, a keyboard-accessible timeline, and reduced-motion support. The headline loads in about 1 second on a slow 4G connection.

**How I built it.** I designed the product and the safety rules, set the testing bar, and used Claude Code as my AI pair programmer to write much of the code. I also brought in an independent adversarial tester, which found 20 safety misses and 12 bugs that I fixed before shipping.

**What's next.** Archived warning maps in the replay, responder route optimization, and a field pilot.

---

## GenHacks (AI, Agentic Systems, Cybersecurity and Dev Tools track) write-up

**What it does.** I built Whiteout, a multi-agent system for winter storms that keeps running on the phone when the power and internet go out.

**The agents, with every handoff visible on screen:**
1. **Dispatcher** routes the question, with help from the on-device model when the wording is unusual ("the radiators went quiet and it's getting chilly" goes to the heat agent).
2. **Forecaster** calls the hazard tools for flash freezes, whiteouts, frostbite and the last safe travel hour, and reads the National Weather Service alerts.
3. **Planner** builds the plan and the furnace-out forecast.
4. **Safety (Guardian)** reviews both the question and the answer against hard rules from the CDC, NWS and Ready.gov, and can approve, change or block. On "Can I run the oven for heat?" it blocks before any planning happens.
5. **Relay and Triage** turn SMS packets and scanned QR codes into a ranked responder board.

**The design decisions I made:**
- **Tools own the facts.** Every number comes from a tested tool, so no agent can make one up.
- **The AI never decides what is safe.** The LLM runs on the device (WebLLM, Qwen2.5 0.5B, WebGPU, about 300 MB downloaded once). It routes questions and offers simpler wording under the exact answer. A number guard rejects any rewrite that changes or invents a number, and the Guardian reviews the rewrite again. I made this rule after testing showed the small model could keep the numbers but change the advice.
- **Graceful degradation:** online, then on-device, then SMS, then paper. Even with no model at all, the answers keep the same substance.

**Proof:**
- 167 of 167 safety evals, including 78 adversarial questions from an independent tester.
- 97 unit tests with 99% core coverage.
- A 45-step automated click-through.
- An automated offline test.

**How I built it.** I designed the agent architecture and the safety rules, and used Claude Code as my AI pair programmer to write much of the code under my direction.

---

## Videos (final)

| File | Length | Submit to |
|---|---|---|
| `whiteout-video/out/whiteout-main.mp4` | 2:46 | Arbiter Hacks (2-3 min), GenHacks (3 min max) |
| `whiteout-video/out/whiteout-extended.mp4` | 3:55 | Hackstead: Winterfest (3-5 min) |

Uploaded (Unlisted):
- Main cut (2:46): https://youtu.be/nqdy67Z8Emc (use for Arbiter and GenHacks)
- Extended cut (3:55): https://youtu.be/eNxGiv_V9tw (use for Hackstead)

## Gallery images

The `screens/` folder has 1440x900 screenshots of the final app for the Devpost image gallery, in this order: plan, real NWS bulletin, stuck in car, power-out mode, neighbors, responder board, safety report card.
