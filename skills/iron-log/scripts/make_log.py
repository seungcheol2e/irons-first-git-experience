#!/usr/bin/env python3
"""IRON LOG — 운동 내용을 앱과 똑같은 모양의 일지로 만든다 (파이썬 3.8+ · 표준 라이브러리만 · 네트워크 안 씀).

입력: 일지 JSON (스키마 v1)
  {
    "date": "2026-12-29",            # 'YYYY-MM-DD' 또는 "오늘" / "어제" / "그제" · 없으면 오늘 (한국 시간)
    "minutes": 75,                   # 운동 시간(분) · 모르면 생략
    "title": "가슴 · 삼두",           # 선택
    "place": "동네 헬스장",           # 선택 · 운동한 곳 (사용자가 말했을 때만)
    "exercises": [
      {"name": "벤치프레스", "rows": [{"kg": 60, "reps": 10, "sets": 5}]},
      {"name": "딥스", "rows": [{"reps": 12, "sets": 3}]},    # 무게를 안 썼으면 kg 생략
      {"name": "실내 자전거", "rows": [{"minutes": 30}]}       # 유산소 · 버티기는 횟수 대신 시간(분)
    ]
  }

출력 (표준 출력)
  [일지]         정해진 모양의 글 — 앱의 '글로 복사'와 글자 하나까지 같음
  [앱에서 열기]   앱을 여는 링크 (…#log=…) — 열면 카드가 채워져 있고 '캡처해서 복사'만 누르면 됨
  [앱 파일]       일지가 들어 있는 앱 한 장 (iron-log-YYYY-MM-DD.html) — 호스팅 없이도 열림
                 같은 날 다른 일지가 이미 있으면 덮어쓰지 않고 -2, -3 … 을 붙인다

  python3 make_log.py --in log.json
  python3 make_log.py --in log.json --out-dir ./out --accent green --opacity 60
  echo '{"exercises":[{"name":"풀업","rows":[{"reps":10,"sets":5}]}]}' | python3 make_log.py
"""
import argparse
import base64
import datetime as _dt
import json
import math
import os
import re
import sys
import tempfile
import unicodedata
from pathlib import Path

SCHEMA = 1
LIMITS = {"exercises": 40, "rows": 12, "name": 60, "title": 40, "place": 40, "kg": 2000, "reps": 9999, "sets": 999, "minutes": 1440}
DEFAULT_APP_URL = "https://seungcheol2e.github.io/irons-first-git-experience/"
EMBED_SLOT = '<script type="application/json" id="ironlog-embed">null</script>'
DOW = ["일", "월", "화", "수", "목", "금", "토"]
LB_TO_KG = 0.45359237

LOG_KEYS = {"v", "date", "minutes", "title", "place", "exercises"}
EX_KEYS = {"name", "rows"}
ROW_KEYS = {"kg", "lb", "reps", "minutes", "sets"}
IGNORED_KEYS = {"id", "createdAt", "updatedAt"}          # 앱 백업에 붙어 있는 값 — 그냥 무시


class InputError(Exception):
    pass


# ── 자바스크립트와 같은 반올림 · 숫자 쓰기 (앱과 결과가 달라지지 않게) ──
def js_round(x):
    """Math.round — .5는 언제나 위로."""
    f = math.floor(x)
    return f + 1 if x - f >= 0.5 else f


def fmt_num(n):
    """62.5 → '62.5' · 8450 → '8,450' (소수 둘째 자리까지 · 뒤 0은 뗌)."""
    v = js_round(n * 100) / 100
    s = str(int(v)) if v == int(v) else repr(v)
    head, dot, tail = s.partition(".")
    head = re.sub(r"\B(?=(\d{3})+(?!\d))", ",", head)
    return head + dot + tail


_NUM_RE = re.compile(r"^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$")


def clean_num(v, maximum, step):
    """양수만 · step 단위로 반올림 · 최댓값까지. 못 쓰는 값은 None."""
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, str):
        v = v.replace(",", ".").strip()
        if not _NUM_RE.match(v):
            return None
        v = float(v)
    if not isinstance(v, (int, float)) or not math.isfinite(v) or v <= 0:
        return None
    n = js_round(v / step) * step
    n = js_round(n * 100) / 100
    if n <= 0:
        return None
    n = min(n, maximum)
    return int(n) if n == int(n) else n


_CTRL_RE = re.compile("[\u0000-\u001f\u007f\u2028\u2029]+")
_SPACE_RE = re.compile("[\t\n\u000b\u000c\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+")


def clean_text(v, maximum):
    if v is None:
        return ""
    s = _SPACE_RE.sub(" ", _CTRL_RE.sub(" ", str(v))).strip(" ")
    return unicodedata.normalize("NFC", s)[:maximum].strip(" ")


def parse_date(s):
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", s or "")
    if not m or int(m.group(1)) < 100:
        return None
    try:
        return _dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    except ValueError:
        return None


RELATIVE_DAYS = {"오늘": 0, "today": 0, "어제": -1, "yesterday": -1, "그제": -2, "그저께": -2}


def today_ymd(utc_offset_hours=9.0):
    """오늘 날짜 — 기본은 한국 시간(UTC+9). 코드 실행 환경의 시계는 보통 UTC라서 그대로 쓰면 하루 어긋날 수 있다."""
    now = _dt.datetime.now(_dt.timezone.utc) + _dt.timedelta(hours=utc_offset_hours)
    return now.strftime("%Y-%m-%d")


# ── 입력 확인 + 다듬기 (앱의 normalizeLog + exportLog와 같은 결과) ──
def _pos(n):
    return isinstance(n, (int, float)) and not isinstance(n, bool) and n > 0


def _check_keys(obj, allowed, where):
    extra = [k for k in obj if k not in allowed and k not in IGNORED_KEYS]
    if extra:
        raise InputError("%s: 모르는 항목 %s — 쓸 수 있는 것은 %s" % (where, ", ".join(sorted(map(str, extra))), ", ".join(sorted(allowed))))


def normalize(raw, today=None, warnings=None):
    """입력 JSON → 내보내는 모양의 일지 { v, date, [minutes], [title], [place], exercises:[{name, rows:[{[kg],[reps 또는 minutes],[sets]}]}] }"""
    warn = warnings.append if warnings is not None else (lambda _w: None)
    if isinstance(raw, dict) and isinstance(raw.get("log"), dict):
        raw = raw["log"]                                    # { "log": {…} } 로 감싼 것도 받는다
    if not isinstance(raw, dict):
        raise InputError("일지는 JSON 객체여야 해요: {\"date\": …, \"exercises\": […]}")
    _check_keys(raw, LOG_KEYS, "일지")

    date = raw.get("date")
    if date is None or date == "":
        date = today or today_ymd()                         # 말하지 않았으면 오늘 (일지 첫머리에 날짜가 보이므로 따로 알리지 않는다)
    elif isinstance(date, str) and date.strip().lower() in RELATIVE_DAYS:
        base = parse_date(today or today_ymd())
        date = (base + _dt.timedelta(days=RELATIVE_DAYS[date.strip().lower()])).strftime("%Y-%m-%d")
    elif not isinstance(date, str) or not parse_date(date.strip()):
        raise InputError("date는 'YYYY-MM-DD' 꼴의 실제 날짜(또는 \"오늘\" · \"어제\" · \"그제\")여야 해요: %r" % (date,))
    date = date.strip()

    out = {"v": SCHEMA, "date": date}

    minutes = raw.get("minutes")
    if minutes not in (None, "", 0):
        m = clean_num(minutes, LIMITS["minutes"], 1)
        if m is None:
            raise InputError("minutes는 운동 시간(분)을 나타내는 양수여야 해요: %r" % (minutes,))
        if isinstance(minutes, (int, float)) and minutes > LIMITS["minutes"]:
            warn("운동 시간은 %d분까지만 적을 수 있어 줄였어요" % LIMITS["minutes"])
        out["minutes"] = m

    for key, label in (("title", "제목"), ("place", "위치")):
        value = raw.get(key)
        if value in (None, ""):
            continue
        if not isinstance(value, str):
            raise InputError("%s은(는) 글이어야 해요: %r" % (key, value))
        t = clean_text(value, LIMITS[key])
        if len(clean_text(value, 10 ** 6)) > LIMITS[key]:
            warn("%s은(는) %d자까지만 적을 수 있어 줄였어요" % (label, LIMITS[key]))
        if t:
            out[key] = t

    exercises = raw.get("exercises")
    if exercises is None:
        exercises = []
    if not isinstance(exercises, list):
        raise InputError("exercises는 배열이어야 해요")
    if len(exercises) > LIMITS["exercises"]:
        warn("운동은 %d개까지만 적을 수 있어 뒤는 뺐어요" % LIMITS["exercises"])
        exercises = exercises[: LIMITS["exercises"]]

    out["exercises"] = []
    for i, ex in enumerate(exercises, 1):
        where = "exercises[%d]" % i
        if not isinstance(ex, dict):
            raise InputError("%s: 객체여야 해요 {\"name\": …, \"rows\": […]}" % where)
        # 한 줄짜리는 rows 없이 {"name": …, "kg": …, "reps": …, "sets": …} · {"name": …, "minutes": …} 로 적어도 받는다
        if "rows" not in ex and any(k in ex for k in ROW_KEYS):
            ex = {"name": ex.get("name"), "rows": [{k: ex[k] for k in ex if k in ROW_KEYS}],
                  **{k: ex[k] for k in ex if k not in ROW_KEYS and k != "name"}}
        _check_keys(ex, EX_KEYS, where)
        name = ex.get("name")
        if not isinstance(name, str) or not clean_text(name, LIMITS["name"]):
            raise InputError("%s: name(운동명)이 비어 있어요" % where)
        if len(clean_text(name, 10 ** 6)) > LIMITS["name"]:
            warn("%s: 운동명은 %d자까지만 적을 수 있어 줄였어요" % (where, LIMITS["name"]))
        name = clean_text(name, LIMITS["name"])
        rows = ex.get("rows")
        if rows is None:
            rows = []
        if isinstance(rows, dict):
            rows = [rows]
        if not isinstance(rows, list):
            raise InputError("%s: rows는 배열이어야 해요" % where)
        if len(rows) > LIMITS["rows"]:
            warn("%s: 한 운동에 %d줄까지만 적을 수 있어 뒤는 뺐어요" % (where, LIMITS["rows"]))
            rows = rows[: LIMITS["rows"]]
        out_rows = []
        for j, r in enumerate(rows, 1):
            rwhere = "%s.rows[%d]" % (where, j)
            if not isinstance(r, dict):
                raise InputError("%s: 객체여야 해요 {\"kg\": …, \"reps\": …, \"sets\": …} · {\"minutes\": …}" % rwhere)
            _check_keys(r, ROW_KEYS, rwhere)
            r = dict(r)
            if r.get("lb") not in (None, "", 0):
                if r.get("kg") not in (None, "", 0):
                    raise InputError("%s: kg과 lb를 함께 적을 수 없어요" % rwhere)
                lb = clean_num(r["lb"], 10 ** 6, 0.01)
                if lb is None:
                    raise InputError("%s: lb는 양수여야 해요: %r" % (rwhere, r["lb"]))
                r["kg"] = js_round(lb * LB_TO_KG * 10) / 10
                warn("%s: %slb → %skg으로 바꿔 적었어요" % (rwhere, fmt_num(lb), fmt_num(r["kg"])))
            if r.get("reps") not in (None, "", 0) and r.get("minutes") not in (None, "", 0):
                raise InputError("%s: 한 줄에는 reps(횟수)와 minutes(시간) 가운데 하나만 적어요 — 다른 하나는 name에 적으세요 (예: \"줄넘기 1000회\" + minutes 20)" % rwhere)
            o = {}
            for key, step in (("kg", 0.01), ("reps", 1), ("minutes", 1), ("sets", 1)):
                v = r.get(key)
                if v in (None, "", 0):
                    continue                                # 안 적은 값 — 무게는 안 쓰면 기록하지 않는다
                n = clean_num(v, LIMITS[key], step)
                if n is None:
                    raise InputError("%s: %s는 양수여야 해요: %r" % (rwhere, key, v))
                given = float(v.replace(",", ".")) if isinstance(v, str) else v
                if given > LIMITS[key]:
                    warn("%s: %s는 %s까지만 적을 수 있어 줄였어요" % (rwhere, key, fmt_num(LIMITS[key])))
                elif key == "minutes" and given != n:
                    warn("%s: 시간은 분 단위로만 적을 수 있어 %d분으로 적었어요" % (rwhere, n))
                o[key] = n
            if o:
                out_rows.append(o)
        out["exercises"].append({"name": name, "rows": out_rows})
    return out


# ── 정해진 모양의 글 (앱의 IronModel.toText와 같음) ──
def duration_text(minutes):
    minutes = js_round(minutes or 0)
    if not minutes > 0:
        return ""
    h, m = divmod(minutes, 60)
    return ("%d시간" % h if h else "") + (" " if h and m else "") + ("%d분" % m if m else "")


def row_text(r):
    parts = []
    if _pos(r.get("kg")):
        parts.append(fmt_num(r["kg"]) + "kg")
    if _pos(r.get("reps")):
        parts.append(fmt_num(r["reps"]) + "회")
    elif _pos(r.get("minutes")):
        parts.append(fmt_num(r["minutes"]) + "분")
    if _pos(r.get("sets")):
        parts.append(fmt_num(r["sets"]) + "세트")
    return " × ".join(parts)


def stats(log):
    sets = 0
    vol = 0.0
    for ex in log["exercises"]:
        for r in ex["rows"]:
            s = r["sets"] if _pos(r.get("sets")) else (1 if _pos(r.get("reps")) or _pos(r.get("kg")) else 0)
            sets += s
            if _pos(r.get("kg")) and _pos(r.get("reps")):
                vol += r["kg"] * r["reps"] * s
    return {"exercises": len(log["exercises"]), "sets": sets, "volume": js_round(vol * 100) / 100}


def to_text(log):
    d = parse_date(log["date"])
    dur = duration_text(log.get("minutes", 0))
    head = "%d.%02d.%02d (%s)" % (d.year, d.month, d.day, DOW[(d.weekday() + 1) % 7]) if d else log["date"]
    lines = ["WORKOUT LOG", head + (" · " + dur if dur else "")]
    if log.get("title"):
        lines.append(log["title"])
    if log.get("place"):
        lines.append("위치: " + log["place"])
    exs = log["exercises"]
    if exs:
        lines.append("")
    for i, ex in enumerate(exs, 1):
        n = "%d. %s" % (i, ex["name"])
        if len(ex["rows"]) <= 1:
            lines.append(n + (" — " + row_text(ex["rows"][0]) if ex["rows"] else ""))
        else:
            lines.append(n)
            lines.extend("   " + row_text(r) for r in ex["rows"])
    st = stats(log)
    summary = []
    if st["exercises"]:
        summary.append("%d종목" % st["exercises"])
    if st["sets"]:
        summary.append(fmt_num(st["sets"]) + "세트")
    if st["volume"]:
        summary.append("볼륨 " + fmt_num(st["volume"]) + "kg")
    if summary:
        lines.append("")
        lines.append(" · ".join(summary))
    return "\n".join(lines)


# ── 링크 · HTML ──
def clean_settings(accent=None, tone=None, opacity=None, mode=None):
    """말로 따로 청한 것만 담는다 (담은 값은 앱에 저장된 설정을 바꾼다)."""
    s = {}
    if accent:
        s["accent"] = accent
    if tone:
        s["tone"] = tone
    if opacity is not None:
        if not 0 <= opacity <= 100:
            raise InputError("opacity는 0~100이어야 해요: %r" % (opacity,))
        s["opacity"] = int(js_round(opacity))
    if mode:
        s["opacityMode"] = mode
    return s


def make_payload(log, settings=None, view="preview"):
    p = {"log": log}
    if settings:
        p["settings"] = settings
    if view:
        p["view"] = view
    return p


def compact_json(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def encode_payload(payload):
    return base64.urlsafe_b64encode(compact_json(payload).encode("utf-8")).decode("ascii").rstrip("=")


def make_link(payload, app_url=DEFAULT_APP_URL):
    return app_url.split("#", 1)[0] + "#log=" + encode_payload(payload)


def embed_json(payload):
    """<script> 안에 넣어도 안전한 JSON (HTML이 먼저 읽는 글자는 \\u로)."""
    s = compact_json(payload)
    for ch in ("<", ">", "&", "\u2028", "\u2029"):
        s = s.replace(ch, "\\u%04x" % ord(ch))
    return s


def default_template():
    return Path(__file__).resolve().parent.parent / "assets" / "app.html"


def make_html(payload, template=None):
    path = Path(template) if template else default_template()
    try:
        html = path.read_text(encoding="utf-8")
    except OSError as e:
        raise InputError("앱 파일을 읽지 못했어요 (%s): %s" % (path, e))
    if html.count(EMBED_SLOT) != 1:
        raise InputError("앱 파일에 일지를 심는 자리가 없어요: %s" % path)
    return html.replace(EMBED_SLOT, EMBED_SLOT.replace("null", embed_json(payload)))


# ── 명령줄 ──
def out_dir(explicit=None):
    """파일을 둘 곳 — --out-dir → $OUTPUT_DIR → /mnt/user-data/outputs (있고 쓸 수 있으면) → 지금 폴더.
    지금 폴더가 스킬 폴더 안이면 임시 폴더 (만든 일지가 스킬에 섞여 들어가지 않게)."""
    if explicit:
        return Path(explicit)
    env = os.environ.get("OUTPUT_DIR")
    if env:
        return Path(env)
    shared = Path("/mnt/user-data/outputs")
    if shared.is_dir() and os.access(str(shared), os.W_OK):
        return shared
    here, skill = Path.cwd().resolve(), Path(__file__).resolve().parent.parent
    return Path(tempfile.gettempdir()) if here == skill or skill in here.parents else here


def write_html(folder, date, html):
    """앱 파일 쓰기 — 있던 파일은 덮어쓰지 않는다. 내용이 같으면 그 파일을 그대로 쓰고, 다르면 이름에 -2, -3 … 을 붙인다."""
    data, n = html.encode("utf-8"), 1
    while True:
        out = folder / ("iron-log-%s%s.html" % (date, "" if n == 1 else "-%d" % n))
        try:
            with open(str(out), "xb") as f:
                f.write(data)
            return out
        except FileExistsError:
            if out.is_file() and out.read_bytes() == data:
                return out
            n += 1


def build_parser():
    p = argparse.ArgumentParser(
        description="운동 내용(JSON)을 IRON LOG 앱과 같은 모양의 일지로 만든다: 정해진 글 + 앱을 여는 링크 + 일지가 든 앱 파일(HTML).",
        epilog="JSON은 --in 파일이나 표준 입력으로 준다 (한글을 명령줄에 직접 쓰면 따옴표가 깨지기 쉽다).")
    p.add_argument("--in", dest="infile", metavar="FILE", help="일지 JSON 파일 (없거나 '-'면 표준 입력)")
    p.add_argument("--json", help="일지 JSON 문자열 (짧을 때만)")
    p.add_argument("--out-dir", metavar="DIR", help="앱 파일을 둘 폴더 (기본: $OUTPUT_DIR → /mnt/user-data/outputs → 지금 폴더)")
    p.add_argument("--no-html", action="store_true", help="앱 파일을 만들지 않는다 (글과 링크만)")
    p.add_argument("--accent", choices=["blue", "green"], help="포인트 색 — 사용자가 말로 청했을 때만")
    p.add_argument("--tone", choices=["light", "dark"], help="카드 색 — 사용자가 말로 청했을 때만")
    p.add_argument("--opacity", type=float, metavar="0-100", help="카드 불투명도(퍼센트) — 사용자가 말로 청했을 때만")
    p.add_argument("--mode", choices=["bg", "all"], help="투명하게 할 범위: bg = 카드 면만 · all = 글자까지")
    p.add_argument("--base-url", "--app-url", dest="app_url", default=os.environ.get("IRONLOG_APP_URL") or DEFAULT_APP_URL, help="앱 주소 (기본: %(default)s)")
    p.add_argument("--today", metavar="YYYY-MM-DD", help="'오늘'로 칠 날짜 (기본: 한국 시간의 오늘)")
    p.add_argument("--utc-offset", type=float, default=None, metavar="HOURS", help="오늘을 정할 시간대 (기본 9 = 한국)")
    p.add_argument("--template", metavar="PATH", help="앱 파일 틀 (기본: ../assets/app.html)")
    p.add_argument("--format", choices=["plain", "json"], default="plain", help="출력 모양 (기본 plain · json = {text, url, html_path, log, warnings})")
    return p


def run(args):
    if args.json is not None and args.infile:
        raise InputError("--in과 --json은 하나만 쓰세요")
    if args.json is not None:
        text = args.json
    elif args.infile and args.infile != "-":
        text = Path(args.infile).read_text(encoding="utf-8-sig")
    else:
        if sys.stdin.isatty():
            raise InputError("일지 JSON이 없어요 — --in 파일을 주거나 표준 입력으로 넣으세요 (--help)")
        text = sys.stdin.read()
    try:
        raw = json.loads(text)
    except ValueError as e:
        raise InputError("JSON을 읽지 못했어요: %s" % e)
    if args.today and not parse_date(args.today):
        raise InputError("--today는 'YYYY-MM-DD' 꼴이어야 해요")
    offset = args.utc_offset
    if offset is None:
        try:
            offset = float(os.environ.get("IRONLOG_UTC_OFFSET", "9"))
        except ValueError:
            offset = 9.0
    warnings = []
    log = normalize(raw, today=args.today or today_ymd(offset), warnings=warnings)
    if not log["exercises"] and not log.get("title") and not log.get("place") and not log.get("minutes"):
        raise InputError("적을 내용이 없어요 (운동이 하나도 없음)")
    payload = make_payload(log, clean_settings(args.accent, args.tone, args.opacity, args.mode))
    result = {"text": to_text(log), "url": make_link(payload, args.app_url), "html_path": None, "log": log, "warnings": warnings}
    if not args.no_html:
        folder = out_dir(args.out_dir)
        folder.mkdir(parents=True, exist_ok=True)
        result["html_path"] = str(write_html(folder, log["date"], make_html(payload, args.template)).resolve())
    return result


def main(argv=None):
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass
    args = build_parser().parse_args(argv)
    try:
        result = run(args)
    except InputError as e:
        print("입력 오류: %s" % e, file=sys.stderr)
        return 2
    except OSError as e:
        print("파일 오류: %s" % e, file=sys.stderr)
        return 1

    if args.format == "json":
        print(json.dumps(result, ensure_ascii=False, indent=1))
        return 0
    print("[일지]")
    print(result["text"])
    print()
    print("[앱에서 열기]")
    print(result["url"])
    if result["html_path"]:
        print()
        print("[앱 파일]")
        print(result["html_path"])
    for w in result["warnings"]:
        print("[알림] " + w, file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
