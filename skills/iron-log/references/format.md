# IRON LOG format reference

The single definition of an IRON LOG entry: the data (schema v1) and the text it is written as.
The web app (`js/model.js`, `js/fmt.js`) and this skill's script (`scripts/make_log.py`) both implement
exactly this, and the repository tests compare them on the same cases.

## Contents

1. Data: schema v1
2. Text layout
3. Number and time rules
4. Worked examples
5. Link and embedded data
6. What the app does with an entry

## 1. Data: schema v1

```json
{
  "v": 1,
  "date": "2026-12-29",
  "minutes": 75,
  "title": "가슴 · 삼두",
  "place": "동네 헬스장",
  "exercises": [
    {"name": "벤치프레스", "rows": [{"kg": 60, "reps": 10, "sets": 5}]},
    {"name": "딥스", "rows": [{"reps": 12, "sets": 3}]},
    {"name": "실내 자전거", "rows": [{"minutes": 30}]}
  ]
}
```

| Field | Type | Meaning | Limits |
| --- | --- | --- | --- |
| `v` | number | Schema version. Always 1. The script adds it. | |
| `date` | string | Day of the workout, `YYYY-MM-DD`. | A real calendar date |
| `minutes` | number | Duration of the whole workout in minutes. Absent when unknown. | 1 to 1440, whole minutes |
| `title` | string | Short label for the session. Absent when none. | 40 characters |
| `place` | string | Where the workout was done. Absent when not given. | 40 characters |
| `exercises` | array | In the order they were done. | 40 exercises |
| `exercises[].name` | string | Exercise name. Required. | 60 characters |
| `exercises[].rows` | array | One row per distinct combination of weight and reps (or minutes). May be empty. | 12 rows |
| `rows[].kg` | number | Weight per rep in kilograms. **Absent when no weight was used.** | 0.01 to 2000, two decimals |
| `rows[].reps` | number | Repetitions per set. Absent when not given. | 1 to 9999, whole |
| `rows[].minutes` | number | Time in minutes, **instead of `reps`**: cardio and holds. Per set when there are sets. Absent when not given. | 1 to 1440, whole minutes |
| `rows[].sets` | number | Number of sets. Absent when not given. | 1 to 999, whole |

A row has `reps` or `minutes`, never both. Given both, the script stops with an error and the app keeps `reps`.

Input conveniences accepted by the script only (the app stores the form above):

- `date` may be `"오늘"`, `"어제"`, `"그제"` (also `"today"`, `"yesterday"`), or missing (today). Resolved in
  Korea time (UTC+9) unless `--utc-offset` or `--today` is given.
- A one-row exercise may be written flat: `{"name": "딥스", "reps": 12, "sets": 3}`, `{"name": "실내 자전거", "minutes": 30}`.
- `rows[].lb` instead of `kg`: converted with 1 lb = 0.45359237 kg and rounded to 0.1 kg.
- Values over a limit are cut to the limit, and text is cut to its length limit, each with a notice.
- An unknown field name is an error (for example `weight` instead of `kg`), so nothing is dropped silently.

Text is cleaned the same way everywhere: control characters become spaces, runs of whitespace become one
space, the ends are trimmed, and Hangul is composed (Unicode NFC).

## 2. Text layout

```
WORKOUT LOG
<date line>
<title>                      (only when there is a title)
위치: <place>                 (only when there is a place)
                             (blank line, only when there are exercises)
<one block per exercise>
                             (blank line, only when there is a summary)
<summary line>
```

**Date line**: `YYYY.MM.DD (요일)` then, only when a duration exists, ` · ` and the duration.
The weekday is one of 일 월 화 수 목 금 토. Example: `2026.12.29 (화) · 1시간 15분`.

**Place line**: the literal `위치: ` (colon, one space) then the place. Example: `위치: 동네 헬스장`.

**Exercise block**, numbered from 1:

- One row: `N. 이름 — <row>` (space, em dash U+2014, space).
- No rows: `N. 이름`.
- Two or more rows: `N. 이름` on its own line, then each row on its own line indented by three spaces.

**Row**: the parts that exist, in the fixed order weight, reps or minutes, sets, joined by ` × ` (space, U+00D7, space):
`60kg × 10회 × 5세트`. Without weight: `10회 × 3세트`. Only reps: `15회`. Only sets: `3세트`. Only weight: `32.25kg`.
Cardio: `30분`. Holds: `1분 × 3세트`, `10kg × 1분 × 3세트`.

**Summary line**: the parts that are not zero, joined by ` · ` (space, U+00B7, space):

- `N종목`: number of exercises.
- `N세트`: total sets. A row without `sets` but with reps or weight counts as 1 set. A row with only minutes
  adds no set.
- `볼륨 Nkg` (for example `볼륨 4,056kg`): the sum of weight × reps × sets over rows that have both weight
  and reps (a row without `sets` counts as 1 set). Left out when it is zero.

There is no trailing newline, no emoji and no extra spacing. Lines never end with spaces.

## 3. Number and time rules

- Numbers show at most two decimals with trailing zeros removed: `60`, `62.5`, `32.25`.
- Thousands are grouped with commas: `1,250kg`, `볼륨 13,100kg`.
- Rounding is half up: 62.125 becomes 62.13, and 10.5 reps becomes 11.
- Duration (date line): `45분`, `1시간`, `1시간 15분`, `2시간 15분`. Zero or missing duration is not written.
- Minutes in a row are always written in minutes, also from an hour up: `30분`, `90분`.
- Units are fixed: `kg`, `회`, `분`, `세트`. Pounds never appear: they are converted first.

## 4. Worked examples

Weight on some exercises only, with a title and a place:

```
WORKOUT LOG
2026.12.29 (화) · 1시간 15분
가슴 · 삼두
위치: 동네 헬스장

1. 벤치프레스 — 60kg × 10회 × 5세트
2. 인클라인 덤벨프레스 — 22kg × 12회 × 4세트
3. 딥스 — 12회 × 3세트

3종목 · 12세트 · 볼륨 4,056kg
```

No weight, no duration, no title:

```
WORKOUT LOG
2026.01.03 (토)

1. 풀업 — 10회 × 5세트
2. 푸시업 — 20회 × 4세트

2종목 · 9세트
```

Sets at different weights, and a decimal weight:

```
WORKOUT LOG
2026.12.28 (월) · 1시간

1. 스쿼트
   100kg × 5회 × 2세트
   120kg × 3회 × 3세트
2. 바벨 로우 — 62.5kg × 8회 × 4세트

2종목 · 9세트 · 볼륨 4,080kg
```

Partial rows and a name-only exercise:

```
WORKOUT LOG
2026.07.15 (수) · 45분
코어

1. 행잉 레그레이즈 — 15회
2. 플랭크 1분 — 3세트
3. 스트레칭

3종목 · 4세트
```

Cardio and holds in minutes:

```
WORKOUT LOG
2026.12.27 (일) · 1시간 40분
하체 · 유산소

1. 레그프레스 — 200kg × 10회 × 4세트
2. 플랭크 — 1분 × 3세트
3. 실내 자전거 — 30분
4. 러닝 5km — 28분

4종목 · 7세트 · 볼륨 8,000kg
```

These are the cases in the repository's `tests/fixtures/logs.json`.

## 5. Link and embedded data

Both carry the same payload:

```json
{"log": { "v": 1, "date": "…", "exercises": [] }, "settings": {"accent": "green", "opacity": 60}, "view": "preview"}
```

- `settings` appears only when the user asked for a setting. Keys: `accent` (`blue` or `green`), `tone`
  (`light` or `dark`), `opacity` (0 to 100), `opacityMode` (`bg` = only the card face fades, `all` = text too).
  Settings in a payload replace the ones saved in the app.
- **Link**: `<app url>#log=<payload>` where the payload is compact UTF-8 JSON in base64url without padding.
- **Embedded**: the app file contains `<script type="application/json" id="ironlog-embed">null</script>`.
  The script replaces `null` with the payload, writing `<`, `>` and `&` as `\u003c`, `\u003e`, `\u0026`.

When it starts, the app reads embedded data first, then the link, then the user's saved entries.

## 6. What the app does with an entry

- It opens on the preview with the card drawn. **캡처해서 복사** puts a transparent PNG of the card on the
  clipboard, and the opacity slider sets how see-through the card is.
- The entry is saved to the history kept in that browser. Opening the same entry twice does not duplicate it.
- On a day with only cardio and no workout duration, the card shows the total of the minutes as the workout time.
  The text is not changed by this.
- **빠른 입력** in the app reads the text layout above back into the same entry, so the text alone is enough
  to recreate the card.
