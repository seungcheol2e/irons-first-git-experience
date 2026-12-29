---
name: iron-log
description: "Turns a workout into the user's fixed IRON LOG journal: date, duration, place, then each exercise with weight (left out when none was used), reps (minutes for cardio) and sets. Returns the canonical log text, a link that opens the IRON LOG web app pre-filled (its capture button copies the card image for Instagram), and a self-contained HTML copy of the app with the log inside. Use whenever the user reports lifting or cardio or asks for a workout log, in Korean or English, even if this skill is not named and the message is only a list of exercises. Triggers include: 운동일지, 운동 기록, 웨이트 트레이닝 일지, 오늘 운동, 오운완, 헬스 기록, 인스타 운동 카드, '벤치프레스 60kg 10회 5세트, 자전거 30분', workout log, gym log, lifting log, 'bench press 60kg 10 reps 5 sets'. The layout is fixed, so always run the bundled script instead of formatting by hand. Do not use for training-program design, exercise form advice, or diet and nutrition questions."
compatibility: "Requires Python 3.8+ (standard library only) and a place to write files. Runs offline: no network access or package installation. Works in claude.ai with code execution and file creation turned on, in Claude Code, and in the Claude API code execution container."
metadata:
  version: "1.1.0"
---

# IRON LOG — 운동일지

The user keeps a weight-training journal in the IRON LOG web app. This skill makes the journal entry for a
session **in exactly the app's format**, so every entry looks the same no matter who wrote it.
The format is fixed by the script — never lay it out by hand when the script can run.

Script paths below are relative to this skill's directory (the folder that contains this SKILL.md).

## Steps

1. **Read the session from the user's message** into the JSON below. Record only what the user said.
2. **Write the JSON to a file** (Korean text breaks easily when quoted on a command line), then run:

   ```bash
   python3 scripts/make_log.py --in /tmp/iron-log-input.json
   ```

3. **Reply using the reply format below**, copying the `[일지]` block and the link exactly as printed.
4. If the script printed an `[앱 파일]` path, share that HTML file with whatever file-presenting tool is
   available; with none, give its path. It is the app itself with this log already inside.

If the script exits with `입력 오류`, the message names the field to fix. Fix the JSON and run it again.

## Input JSON

```json
{
  "date": "오늘",
  "minutes": 75,
  "title": "가슴 · 삼두",
  "place": "동네 헬스장",
  "exercises": [
    {"name": "벤치프레스", "rows": [{"kg": 60, "reps": 10, "sets": 5}]},
    {"name": "스쿼트", "rows": [{"kg": 100, "reps": 5, "sets": 2}, {"kg": 120, "reps": 3, "sets": 3}]},
    {"name": "딥스", "rows": [{"reps": 12, "sets": 3}]},
    {"name": "실내 자전거", "rows": [{"minutes": 30}]}
  ]
}
```

| Field | Rule |
| --- | --- |
| `date` | `"YYYY-MM-DD"`, or `"오늘"` / `"어제"` / `"그제"` (the script resolves these in Korea time). Leave it out when the user gave no date: it means today. For "지난 금요일" or "12월 20일", work out the full date yourself. |
| `minutes` (top level) | Duration of the whole workout in minutes ("1시간 15분" is 75). Leave it out if the user did not say. The time of one exercise is not the workout duration: it goes in that exercise's row. |
| `title` | Optional short label, only if the user named the session or body parts ("가슴 삼두 했어" gives "가슴 · 삼두"). Never invent one. |
| `place` | Optional, where the user trained ("스포애니 강남점에서 했어"). Only when the user says it in this message or asks to reuse an earlier one. Never infer it: the card is meant for posting, and a place is personal. |
| `name` | The exercise as the user called it, in the user's language. Keep the same spelling the user used before in this conversation. |
| `kg` | Weight per rep in kilograms. **Leave it out when the user gave no weight** (bodyweight work): the journal then shows only reps and sets. Weight added to a bodyweight move ("풀업 +10kg") is the added weight, 10. For pounds use `"lb"` instead and the script converts. |
| `reps`, `sets` | Whole numbers. Leave out whichever the user did not give: with no set count ("버피 100개") there is no `sets`, not 1. Never guess a number. |
| `minutes` (in a row) | Time of that exercise in whole minutes, **instead of `reps`**, for cardio and holds: "실내 자전거 30분" is `{"minutes": 30}`, "플랭크 1분 3세트" is `{"minutes": 1, "sets": 3}`, "러닝 1시간 10분" is `{"minutes": 70}`. A row never has both. |
| `rows` | One row per distinct combination of weight and reps (or minutes). Sets done at different weights become several rows of the same exercise. |

Reading the numbers:

- With units, follow the units: "60kg 10회 5세트", "10개씩 5세트", "5세트 10회" all mean what they say.
- Without units the app's order applies: **weight, reps, sets**. Three numbers are weight, reps, sets
  ("스쿼트 100 5 5" is 100kg, 5 reps, 5 sets). Two numbers are reps, sets ("풀업 10 3" and "풀업 10x3" are
  10 reps, 3 sets), unless the first can only be a weight: it has a decimal point, is 60 or more, or is 20 or
  more with a second number of 7 or more ("벤치 60 10" is 60kg, 10 reps; "스쿼트 120 5" is 120kg, 5 reps).
  Bodyweight exercises keep reps, sets ("푸시업 30 10"). Keep this order even where `AxB` is written, so the
  skill and the app's own quick input always agree. The one exception is the English form with `@`:
  "3x10 @ 60kg" is 3 sets of 10. If a reading looks unlikely (3 reps for 12 sets), keep it and add one line
  asking the user to confirm.
- Numbered sets are single sets: "1세트 60kg 10회, 2세트 70kg 8회" is two rows with `sets` 1 each.
- A list shares what is written once: "60/70/80kg 10회" is three rows of 10 reps, and "80kg 10/8/6회" is three
  rows at 80kg (no `sets` in either, since none was given). When a set count equals the number of rows
  ("80kg 10/8/6회 3세트"), each row is 1 set.
- Cardio is measured in minutes. Distance, speed, incline, level and calories stay in the name:
  "러닝 5km 30분" is "러닝 5km" with `minutes` 30, and "러닝머신 속도 6으로 20분" is "러닝머신 속도 6" with
  `minutes` 20. With no time given ("러닝 5km") the exercise has no rows. A bare number on a cardio exercise
  is minutes ("자전거 30").
- "오늘 자전거 40분 탔어" is one exercise with `minutes` 40 and no top-level `minutes`. "하체 75분" and
  "1시간 운동했어" are the whole workout, so they go in the top-level `minutes`.
- Seconds are not stored. A time that is not whole minutes stays in the name: "플랭크 90초 3세트" is
  "플랭크 90초" with `sets` 3.
- When both reps and time are given, keep one in the row and put the other in the name: "줄넘기 1000회 20분"
  is "줄넘기 1000회" with `minutes` 20.
- Something the user did not say is simply absent. Do not ask follow-up questions unless no exercise can be
  identified at all.

## Reply format

Reply in the user's language (Korean unless they write in another language). Keep it this short:

````markdown
```text
WORKOUT LOG
2026.12.29 (화) · 1시간 15분
가슴 · 삼두
위치: 동네 헬스장

1. 벤치프레스 — 60kg × 10회 × 5세트
2. 딥스 — 12회 × 3세트
3. 실내 자전거 — 30분

3종목 · 8세트 · 볼륨 3,000kg
```

[IRON LOG에서 열기](https://…#log=…) → **캡처해서 복사** → 인스타그램 스토리에 붙여넣기

(one short line per script notice, if there were any)
(one short line for the HTML file, if one was created)
````

- The code block is the script's `[일지]` output, character for character. Do not translate, reorder,
  re-space or "improve" it, and do not add emoji.
- The link is the script's `[앱에서 열기]` output, complete and unshortened. It opens the app with the card
  filled in and saved to the user's history. On a phone this is the dependable way to copy the card image.
- The HTML file line only says that the app with this log inside is attached (or where it is). For your own
  background: its capture button can be blocked inside a preview pane, and the app then shows the image to
  long-press instead. Explain that only if the user runs into it.
- If the user says the link shows a 404 page, the app's site is not published yet. They turn it on once in the
  GitHub repository (Settings → Pages → Deploy from a branch). Until then they can open the HTML file, or paste
  the text into the app's **빠른 입력**.
- Add script notices (`[알림]`, printed on stderr) as one short line each, for example a pounds conversion.
- Nothing else: no coaching, no summary of what was done, no praise unless the user asks.

## Options

Pass these **only when the user asks for them in this conversation**. They change the settings saved in the
user's app, so leaving them out keeps the user's own choices.

| User says | Flag |
| --- | --- |
| 초록색 / green, 파란색 / blue | `--accent green` or `--accent blue` |
| 어두운 카드 / dark card, 밝은 카드 | `--tone dark` or `--tone light` |
| 불투명도 60% / 반투명하게 | `--opacity 60` (0 to 100) |
| 글자까지 투명하게 / 카드 면만 | `--mode all` or `--mode bg` |

Other flags: `--out-dir DIR` (where the HTML goes), `--no-html` (text and link only), `--today YYYY-MM-DD`
and `--utc-offset HOURS` (if the user is not in Korea), `--format json`. See `python3 scripts/make_log.py --help`.

## Changing an entry

When the user corrects something ("벤치 62.5로 바꿔줘", "스쿼트 한 세트 더 했어"), edit the same JSON and run
the script again. Show the full new entry in the same reply format. Each link is a complete entry on its own.

## When the script cannot run

Without code execution, write the text by hand following `references/format.md` exactly (it defines every
character of the layout, with worked examples). Give the text in a code block and tell the user to paste it
into the app's **빠른 입력**, which reads this text back into the same entry. Do not make up a link: the link
can only come from the script.

## Notes

- The script uses no network and installs nothing. The app file it writes is complete on its own (no fonts,
  images or scripts are loaded from elsewhere), so it also opens offline.
- Files go to `--out-dir`, else the environment's output folder, else the current folder. Never write inside
  this skill's folder.
- The same input always gives the same output, so running the script again is safe. A different entry for the
  same date gets its own file (`-2`, `-3`, …); an existing file is never overwritten.
- `references/format.md` has the full schema, the limits (for example 40 exercises, 12 rows each) and the
  text layout rules. Read it when a case is not covered above.
