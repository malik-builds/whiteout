# Whiteout: submission kit

One project, three hackathons. Copy each section straight into Devpost. Updated on all three Devpost pages 2026-12-11 (new write-ups, tags, thumbnail, 4 new home screen images first). New videos linked too, plus a Watch / Try it / Code line at the top of each write-up.

| | Hackstead: Winterfest | Arbiter Hacks (General Track) | GenHacks (AI / Agentic track) |
|---|---|---|---|
| Due | Dec 20, 5:00 PM ET | Dec 21, 12:00 AM ET (Saturday night) | Dec 26, 5:00 PM ET |
| Video (live on Devpost) | https://youtu.be/jrpXYp9KdZY (3:00) | https://youtu.be/erAvrFoGWBk (2:40) | https://youtu.be/erAvrFoGWBk (2:40) |
| Old video (replace) | https://youtu.be/mgM01VC54og | https://youtu.be/nqdy67Z8Emc | https://youtu.be/nqdy67Z8Emc |
| Needs | Repo + live link + video + what I made vs tools | Public repo + video + description | Repo + video + track |

Hackstead's official rules allow teams of 1 to 4, so a solo entry is fine.

**Links:**
- Live: https://malik-builds.github.io/whiteout/
- Code: https://github.com/malik-builds/whiteout

**Elevator pitch (all three):** A winter storm app that keeps working when the power and internet go out, built for families, neighbors, and first responders.

**Built with:** typescript, react, vite, pwa, webgl, web-speech-api, webllm, webgpu, open-meteo, national-weather-service, playwright

---

## Hackstead: Winterfest write-up

## Inspiration
On December 23, 2022, Northeast Ohio went from 39°F to 5°F in six hours. I'm a high school senior in Solon, Ohio, and that storm hit my area. Roads iced over fast, winds gusted over 50 mph, and the National Weather Service warned the wind could bring down power lines. What I found when I looked into it is that the worst part comes after the snow, when houses go cold, oxygen machines run on batteries, and nobody has checked on the neighbor who lives alone. Most storm apps need the internet, so they stop working right when people need them. That's why I made one rule for this project: it has to keep working when the power and internet go out.

## What it does
The first thing you see is your house in the storm. It's a real photo of a snowy house at night, and the weather on it comes from the real 2022 data hour by hour, so the snow, wind and whiteout build as the storm gets worse. When I cut the power, the lights flicker and go out, and frost creeps across the screen as the house cools from 68°F to 46°F over 12 hours. You can tap the living room, the pipes, the car, the furnace, the front door, or the upstairs window to see what matters there right now. Or you can press Talk, ask out loud, and hear the answer back.

Behind the house, Whiteout has one screen for families, one for neighbors, and one for first responders.

- Families: a plan in deadline order, like "Be home by 2:00 AM." It also has a furnace-out clock that shows when the pipes freeze and when the house gets too cold to be safe, a printable plan for the fridge, and Ask Whiteout for questions like "Can I run the oven for heat?" The answer is no, and it explains why.
- Neighbors: a check-in list for whoever watches the block. If someone older, sick, or caring for a baby goes quiet for 3 hours, they move to the top of the list. A whole household's status fits in one text message or a QR code another phone can scan with no internet.
- First responders: every household ranked by how many hours until someone could get hurt, with the reasons shown, and a map of the blocks nobody has heard from.

When the power goes out, the screen goes black to save battery and everything still works offline. There's also a "stuck in my car" mode with safety steps, an engine timer, and a text with your location. To show it working, the demo replays the real 2022 storm hour by hour, with the real National Weather Service warnings showing up at the hour they were sent.

## How I built it
I planned the whole product before building: the three screens, the offline rule, and the rule that the AI never decides what is safe. I built it as a web app you can install that works offline, using React and TypeScript. The storm math is real: the National Weather Service wind chill formula, flash-freeze detection, and Newton's law of cooling for the furnace-out clock. A safety agent checks every question and answer against rules from the CDC, the National Weather Service, and Ready.gov.

I treated it like a real launch. I set a bar of 103 automated tests, a 52-step click-through of every button, an offline test, and an accessibility check. Then I had an independent tester try to break it. That found 20 dangerous questions the safety agent got wrong and 12 bugs, and I fixed every one before I shipped.

## What I made vs. the tools I used
I came up with the idea, designed the product, made the feature and safety decisions, set the testing bar, and tested the app myself. Everything was built during the hackathon, and the commit history shows it. I used Claude Code as my AI pair programmer to write a lot of the code under my direction, and the tests I required check its work. Libraries: React, Vite, vite-plugin-pwa, WebLLM, jsQR, qrcode-generator, and IBM Plex fonts. Data: Open-Meteo, the National Weather Service, and the Iowa Environmental Mesonet archive. Photos: the house at night by Allen Boguslavsky and the window frost by Raisa Milova, both from Unsplash under the Unsplash License. I wrote the WebGL weather effects that run on top of them.

## Challenges
The hardest part was making AI safe enough for an emergency. In testing, the small AI model on the phone kept every number in an answer but changed the advice, and that's a big problem when someone's safety depends on it. So I changed its job. It helps understand questions that are worded in a weird way, but the exact answer from the safety checks always shows first, and if the AI changes a number, its version gets thrown out.

Making the house look real was hard too. My first snow looked like big cartoon circles, so I rebuilt it as layers of small flakes that streak with the real wind speed. I also had to fit a household's whole status into one 160-character text that still works if a texting app splits it into two lines. And the safety agent once read "Do not drive now" as a question and blocked its own good advice. The outside tester caught that.

## Accomplishments I'm proud of
- It actually works offline. An automated test cuts the internet, and the plan, the safety agent, and the responder board keep running.
- 167 out of 167 safety checks pass, including 78 trick questions from the outside tester.
- The National Weather Service's warning on Dec 21, 2022 said "A flash freeze is possible." Whiteout finds that same flash freeze on its own from the raw weather data.

## What I learned
What I realize is that in a storm, the people who need help the most are often the ones who can't ask for it. That's why Whiteout treats silence as a warning. I also learned that testing is where a lot of the real work is, because the tester found problems I would not have caught on my own.

## What's next
I want to test it with a real block club and community emergency team near Cleveland, add Spanish, and add a route planner so responders know which doors to knock on first.

---

## Arbiter Hacks (General Track) write-up

## What it does
I built Whiteout, a winter storm app that keeps working offline. It opens on a live scene of your house in the storm, driven by the real weather data. It replays the real December 23, 2022 Ohio blizzard hour by hour or runs on the live forecast, and it has screens for families, neighbors, and first responders that all share one data model.

## Technical execution
What I focused on most was making the core something I could prove works.
- The storm math is plain TypeScript: the NWS wind chill formula checked against the NWS chart, flash-freeze and whiteout detection, the last safe hour to drive, and a furnace-out forecast that runs Newton's law of cooling against the hourly outdoor forecast.
- 103 unit tests cover 99% of the core code lines, including 500 random round trips of the text message format.
- The clock and the data source are swappable, so the replay, the tests, and the safety checks all run through the same code.
- It's a PWA with a service worker that saves everything to the phone. An automated Playwright test cuts the network, reloads, and checks that everything still works.
- The home screen is a WebGL2 shader I wrote. Snow amount, wind streaks, whiteout haze, daylight and frost are all computed from the hourly data and the house's indoor temperature, and the house lights go dark when the power is cut.
- A 52-step automated click-through tests every button, including a fake camera scanning a real QR code, and an axe-core audit finds zero accessibility problems in both themes.

## What's new about it
- The Whiteout Packet is a format I designed that fits a household's status into 160 characters with a checksum, so it can go by text, QR code, or paper.
- Silence counts as risk. The board ranks households by hours until someone could get hurt, and vulnerable households that go quiet move up.
- The AI model runs on the device with a number guard. Qwen2.5 0.5B runs on WebGPU in the browser and helps route questions, and if it changes or invents a number, its answer gets rejected.
- The real 2022 National Weather Service bulletins show up in the replay at the hour they were sent.

## Completeness and polish
It has a live storm home screen with tappable spots and voice Talk, four more working screens, live and replay modes, a power-out mode, a stuck-in-my-car mode, QR scanning with the camera, a printable fridge plan, a phone layout, a timeline you can use with the keyboard, and reduced motion support. The headline loads in about 1 second on a slow 4G connection.

## How I built it
I designed the product and the safety rules, set the testing bar, and used Claude Code as my AI pair programmer to write a lot of the code. An independent tester found 20 safety misses and 12 bugs, and I fixed all of them before I shipped.

Libraries: React, Vite, vite-plugin-pwa, WebLLM, jsQR, qrcode-generator, and IBM Plex fonts. Data: Open-Meteo, the National Weather Service, and the Iowa Environmental Mesonet archive. Photos: the house at night by Allen Boguslavsky and the window frost by Raisa Milova, both from Unsplash under the Unsplash License.

## What's next
I want to add maps of the old warning areas to the replay, plan routes for responders, and test it with a real neighborhood.

---

## GenHacks (AI, Agentic Systems, Cybersecurity and Dev Tools track) write-up

## What it does
I built Whiteout, a set of AI agents for winter storms that keeps running on the phone when the power and internet go out. It opens on a live scene of your house in the storm, and you can talk to it. Press Talk, ask out loud, and the agents answer and read it back. Typing and the spoken answers work offline, but voice input in Chrome needs signal.

## The agents
Every handoff between agents shows on screen, so you can see how it decided.
1. Dispatcher figures out what the question is about. When the wording is unusual, the AI model on the phone helps, so "the radiators went quiet and it's getting chilly" goes to the heat agent.
2. Forecaster calls the tools for flash freezes, whiteouts, frostbite, and the last safe hour to drive, and reads the National Weather Service alerts.
3. Planner builds the plan and the furnace-out forecast.
4. Safety checks the question and the answer against rules from the CDC, the NWS, and Ready.gov, and it can approve, change, or block either one. When someone asks "Can I run the oven for heat?" it blocks it before any planning happens.
5. Relay and Triage turn text messages and scanned QR codes into a ranked list for responders.

## Decisions I made
- Tools own the facts. Every number comes from a tested tool, so no agent can make one up.
- The AI never decides what is safe. The model runs on the device with WebLLM (Qwen2.5 0.5B on WebGPU, about 300 MB downloaded once). It helps route questions and can offer simpler wording under the exact answer. If it changes or invents a number, its version gets thrown out, and the safety agent checks it again. I made this rule after testing showed the small model could keep the numbers but change the advice.
- It keeps working as things fail. It goes from online, to on the device, to text messages, to paper, and even with no AI model the answers say the same thing.

## Proof
167 out of 167 safety checks pass, including 78 trick questions from an independent tester. It also has 103 unit tests with 99% coverage of the core code, a 52-step automated click-through, and an automated offline test.

## How I built it
I designed the agents and the safety rules and used Claude Code as my AI pair programmer to write a lot of the code under my direction.

Libraries and APIs: React, Vite, vite-plugin-pwa, WebLLM, jsQR, qrcode-generator, and IBM Plex fonts. Data: Open-Meteo, the National Weather Service, and the Iowa Environmental Mesonet archive. Photos: the house at night by Allen Boguslavsky and the window frost by Raisa Milova, both from Unsplash under the Unsplash License.

---

## Gallery images

Put the new home screen first so it becomes the thumbnail. Order:
1. screens/v2/2-blizzard-9am.png (caption: My house in the real 2022 blizzard, 9 AM)
2. screens/v2/3-power-out-12h.png (caption: Power out for 12 hours, 46°F inside and frost on the glass)
3. screens/v2/4-tap-living-room.png (caption: Tap any part of the house to see what matters there)
4. screens/v2/5-phone.png (caption: The same screen on a phone)
5. then the older screens/ images: plan, real NWS bulletin, stuck in car, neighbors, responder board, safety report card.
