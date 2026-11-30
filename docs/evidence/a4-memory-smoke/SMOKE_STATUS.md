# A4 live smoke status — 2026-11-30

**URL:** https://hirehub-dev.vercel.app/  
**Full report:** [`docs/ASSESSMENT_4_LIVE_UI_FULFILLMENT.md`](../../ASSESSMENT_4_LIVE_UI_FULFILLMENT.md)

## Seeker `/seeker/assistant` (Memory demo path)

| Check | Result |
|-------|--------|
| Live home / auth | **PASS** |
| Session 1 learn (“I know React. Find suitable jobs for me”) | **PASS** — 2 React-matched jobs (`10-demo-…`) |
| Session 2 recall (“finds jobs for me”) | **PASS** — 2 React-matched jobs; durable recall (`11-demo-…`) |
| Settings Forget my agent memory UI | **PASS** |
| Forget API delete | **PASS** — 6 sessions / 28 events / 8 semantic |
| Cold start after forget | **PASS** — colder / less personalized results |

## Recruiter

| Check | Result |
|-------|--------|
| `/recruiter/agent` page loads | **PASS** |
| Agent chat job gate | **By design** — owned listings required for shortlist/outreach |
| Empty-state guidance | **Delivered** — Post a job / Company links |
| Settings forget-me | **PASS** |

## Screenshots

`01`–`05` seeker · `07` recruiter agent · `08` recruiter jobs · `09`–`11` live demo captures  
Primary demo pair (2026-11-30): `10-demo-session1-learn-react.png` + `11-demo-session2-recall-finds.png`  
Figure 1 in the submission report uses `02-session2-recall.png` (= Session 2 durable recall).
