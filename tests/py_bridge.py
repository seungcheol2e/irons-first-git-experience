"""시험용 — 표준 입력의 사례 배열을 스킬 스크립트(make_log.py)로 돌려 결과 배열을 낸다."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "skills" / "iron-log" / "scripts"))
import make_log as m  # noqa: E402

out = []
for c in json.load(sys.stdin):
    try:
        warnings = []
        log = m.normalize(c["input"], today=c.get("today"), warnings=warnings)
        payload = m.make_payload(log, c.get("settings") or None)
        out.append({"ok": True, "text": m.to_text(log), "log": m.compact_json(log), "url": m.make_link(payload, "https://example.test/app/"),
                    "embed": m.embed_json(payload), "html": m.make_html(payload) if c.get("html") else None, "warnings": warnings})
    except m.InputError as e:
        out.append({"ok": False, "error": str(e)})
sys.stdout.reconfigure(encoding="utf-8")
json.dump(out, sys.stdout, ensure_ascii=False)
