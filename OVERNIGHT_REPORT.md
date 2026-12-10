# Whiteout: overnight report (Dec 9 to Dec 10, 2026)

Everything stayed private. Nothing was posted, published or sent. The code is in the private GitHub repo and on this Mac.

## The short version

- **3 new features:** camera QR scan, the real 2022 weather warnings in the replay, and a stuck-in-my-car mode.
- **33 problems fixed:** 20 safety-agent misses, 12 bugs from an independent bug hunt, and 1 contrast issue.
- **Much stronger proof for the judges:**

| | Before tonight | Now |
|---|---|---|
| Unit tests | 81 | **97** |
| Safety checks passing | 83 of 83 | **167 of 167** |
| Automated click-through checks | 39 | **45** |
| Code covered by tests | about 94% | **99%** |
| Accessibility issues | 0 | **0** (re-checked after every change) |

## 1. Research

I tried to see what other teams are building. All three hackathons (Hackstead, Arbiter, GenHacks) keep their project galleries hidden until judging, and their update pages had no new judging information. Two useful findings:

- **Hackstead's official rules say teams can be 1 to 4 people, so you can enter solo.** That settles the open question.
- **Hackstead's judges score three things:** creativity, whether it works, and how clearly it's explained. We're strong on all three.

## 2. New features

1. **Scan a neighbor's QR code with the camera.** The neighbor screen has a "Scan their QR" button. Point it at another phone's Whiteout status code and that household goes straight onto the board, with no internet needed. This completes the "phone to phone when the network is down" story. It's tested automatically with a fake camera showing a real code.
2. **The real 2022 weather warnings in the replay.** As the replay clock moves, the actual National Weather Service Cleveland bulletins appear at the hour they were issued: the Winter Storm Watch, the Winter Storm Warning, the Wind Chill Warning, the Blizzard Warning and the advisories. Each links to the original. The Weather Service's own Dec 21 warning said "A flash freeze is possible", the same event Whiteout finds on its own from the raw weather data. That's a strong line for the video and for judges.
3. **"I'm stuck in my car" mode.** A red button opens:
   - five life-saving steps (stay with the car, clear the tailpipe, run the engine 10 minutes an hour, make the car visible, keep moving),
   - a live engine timer,
   - a one-tap help text with your exact location.

   It uses Ready.gov guidance and a real Ohio fact from the National Weather Service: in the 1978 blizzard, 22 of the 51 people who died were walking after leaving their cars or cold homes.

## 3. The safety agent got much smarter

An independent tester wrote 78 new tricky questions the safety agent had never seen. It got **20 wrong**. All are fixed now, and the 78 questions became permanent tests. The worst problems it had:

- **It blocked its own good advice.** It read "Do not drive now" as a question, so it blocked Whiteout's own "do not drive" answers in 55 of the 120 replay hours. Fixed.
- It let through: thawing pipes with a torch, a propane heater indoors, "I'm cold, should I turn on the oven", a fireplace with the flue closed, a melting heater cord, a smoke alarm going off, and sleeping in the car with the engine running.
- It missed emergencies: "the baby is not waking up", "fainted and the furnace smells weird", "mumbling and stumbling after being in the cold", "had a heart attack last year and NOW has chest pain", and "fell on the ice and can't get up".

## 4. Other bugs fixed

1. A status text dated in the future could hide newer, more urgent news. Now it's rejected with a clear message.
2. A status text split across two lines by a texting app was rejected. Now it's read correctly.
3. Live mode showed the wrong "now" if your phone was in a different time zone than the forecast. Now it uses the forecast location's own time.
4. Corrupted saved settings could break the furnace clock. Every saved setting is now checked.
5. A huge pasted note could stretch the page sideways. Texts over 160 characters are now rejected, and long words wrap.
6. The fridge printout said "Stay off the roads" on calm days. Fixed.
7. The same need could be listed twice. Fixed.
8. "heard now ago" now reads "heard just now".
9. The neighbor screen and the responder board used slightly different 3-hour silence rules. They now match. The headline also no longer counts neighbors who simply haven't texted yet.
10. The inside-temperature box accepted 500°F and blank values. It's now limited to 20-90°F.
11. Emoji or accented names became blank. "José 😀" now becomes "Jose".
12. The safety agent sometimes repeated the same advice twice in one answer. Fixed.

Also from earlier in the evening:
- The on-device AI now has a safer job. It understands oddly worded questions ("the radiators went quiet and it's getting chilly" goes to the heat answer). The exact, safety-checked answer always shows first.
- All heat-loss numbers now come from one shared calculation, so they always match.

## 5. Final checks on the finished build

- **97 of 97 unit tests pass**, covering 99% of the core code.
- **45 of 45 automated click-through checks pass,** with zero errors. They cover every button, every feature, the camera scan, stuck-in-car mode, the real bulletins, phone layout and speed.
- **Full sweep:** 4 screens × all 120 storm hours × desktop and phone widths, with zero issues.
- **Offline test passes:** with the internet cut, the plan, the safety agent and the responder board all still work.
- **Accessibility audit:** zero issues on all 4 screens, in both the normal and the power-out theme.
- **Speed:** the headline shows in about 1.1 seconds on a slow 4G phone connection.

## 6. Video (re-recorded on the final app)

| Cut | Length | Use it for |
|---|---|---|
| `whiteout-video/out/whiteout-main.mp4` | **2:46** | Arbiter (2-3 min) and GenHacks (3 min max) |
| `whiteout-video/out/whiteout-extended.mp4` | **3:55** | Hackstead (3-5 min) |

- **Every scene was re-recorded** from the current app, so the video matches it exactly.
- **New beats in both cuts:**
  - The real Dec 21 Weather Service bulletin saying "A flash freeze is possible," shown right above Whiteout's own "Flash freeze: 39°F to 5°F."
  - Stuck-in-my-car mode.
- **The extended cut also adds the camera QR scan.**
- **Updated numbers:** 167 of 167 safety checks, 97 tests, and on the proof screen, the 45-step check, 99% coverage, the offline test and zero accessibility issues.
- **Audio** is at the standard loudness with no clipping, and captions never cover the app.
- **The first version is saved** in `whiteout-video/out/v1/`.
- One small change to the script: "texts your location" became "texts your location in one tap," because the app prepares the text and you press send.

## 7. Waiting on you

1. Decide when to make the code and website public (needed to submit Hackstead and Arbiter).
2. Watch the new videos once and listen to the voice.
3. Register on the three Devpost pages.
4. Upload the videos to YouTube as Unlisted.
