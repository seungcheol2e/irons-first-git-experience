#!/usr/bin/env python3
"""앱 소스 → 스킬에 넣을 것들을 다시 만든다 (파이썬 표준 라이브러리만).

  ① skills/iron-log/assets/app.html   index.html + css + js를 합친 파일 하나짜리 앱 (스킬이 일지를 심어 건넨다)
  ② dist/iron-log.zip                 claude.ai에 올리는 스킬 묶음 (맨 위에 iron-log/ 폴더)

  python3 tools/build.py            # 다시 만들기
  python3 tools/build.py --check    # 만들어 둔 것이 지금 소스와 같은지만 확인 (다르면 종료 코드 1)
"""
import base64
import io
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILL = ROOT / "skills" / "iron-log"
APP_OUT = SKILL / "assets" / "app.html"
ZIP_OUT = ROOT / "dist" / "iron-log.zip"
SKILL_FILE_RE = re.compile(r"SKILL\.md|LICENSE(\.txt)?|assets/app\.html|references/[\w-]+\.md|scripts/[\w-]+\.py")   # 묶음에 넣을 파일
ALLOWED_KEYS = {"name", "description", "license", "compatibility", "metadata", "allowed-tools"}


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8")


# ── ① 파일 하나짜리 앱 ──
def build_app():
    html = read("index.html")

    def css(m):
        return "<style>\n" + read(m.group(1)).strip() + "\n</style>"

    def js(m):
        src = read(m.group(1)).strip()
        # 스크립트 안의 '</script' · '<!--' 는 HTML이 먼저 읽어 버린다
        src = re.sub(r"</(script)", r"<\\/\1", src, flags=re.I).replace("<!--", "<\\!--")
        return "<script>\n" + src + "\n</script>"

    html, n_css = re.subn(r'<link rel="stylesheet" href="([^"]+)">', css, html)
    html, n_js = re.subn(r'<script src="([^"]+)"></script>', js, html)
    if n_css != 1 or n_js < 8:
        raise SystemExit("index.html 모양이 바뀌었어요 (css %d · js %d)" % (n_css, n_js))

    icon = "data:image/svg+xml;base64," + base64.b64encode((ROOT / "icons" / "favicon.svg").read_bytes()).decode("ascii")
    html = html.replace('<link rel="icon" href="icons/favicon.svg" type="image/svg+xml">', '<link rel="icon" href="%s" type="image/svg+xml">' % icon)
    # 파일 하나만 있으니 옆 파일을 가리키는 줄은 뗀다
    html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', "")
    html = html.replace('<link rel="apple-touch-icon" href="icons/icon-180.png">\n', "")
    left = re.findall(r'<(?:link|script|img)\b[^>]*\b(?:href|src)="(?!data:|#)[^"]*"', html)
    if left:
        raise SystemExit("아직 바깥 파일을 가리키는 곳이 있어요: %s" % left)
    if html.count('<script type="application/json" id="ironlog-embed">null</script>') != 1:
        raise SystemExit("일지를 심는 자리(ironlog-embed)가 하나여야 해요")
    return html


# ── ② 스킬 묶음 ──
def check_skill(files):
    """claude.ai에 올릴 때 걸리는 것들을 미리 본다 (이름 · 설명 · 허용된 항목 · SKILL.md는 하나)."""
    problems = ["스킬 폴더에 있으면 안 되는 파일: " + n for n in files if not SKILL_FILE_RE.fullmatch(n)]   # 만든 일지가 섞여 올라가지 않게
    if [n for n in files if n.endswith("SKILL.md")] != ["SKILL.md"]:
        problems.append("SKILL.md는 스킬 폴더 바로 아래에 하나만 있어야 해요")
        return problems
    text = files["SKILL.md"].decode("utf-8")
    m = re.match(r"^---\n(.*?)\n---\n", text, flags=re.S)
    if not m:
        return ["SKILL.md 첫 줄이 --- 로 시작하는 머리말이 아니에요"]
    keys = re.findall(r"^([A-Za-z][\w-]*):", m.group(1), flags=re.M)
    extra = [k for k in keys if k not in ALLOWED_KEYS]
    if extra:
        problems.append("머리말에 쓸 수 없는 항목: %s" % ", ".join(extra))
    name = re.search(r"^name: (.+)$", m.group(1), flags=re.M)
    desc = re.search(r'^description: "(.*)"$', m.group(1), flags=re.M)
    if not name or name.group(1) != SKILL.name:
        problems.append("name이 폴더 이름(%s)과 같아야 해요" % SKILL.name)
    elif not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", name.group(1)) or len(name.group(1)) > 64 or re.search("claude|anthropic", name.group(1)):
        problems.append("name은 소문자 · 숫자 · 하이픈만, 64자 이하 ('claude' · 'anthropic' 제외)")
    if not desc:
        problems.append('description은 큰따옴표로 감싼 한 줄이어야 해요')
    else:
        d = desc.group(1)
        if not d or len(d) > 1024 or len(d.encode("utf-8")) > 1024:
            problems.append("description은 1~1024자(바이트로도)여야 해요: 지금 %d자 · %d바이트" % (len(d), len(d.encode("utf-8"))))
        if re.search(r'[<>"\\]', d):
            problems.append("description에 < > \" \\ 를 쓸 수 없어요")
    body = text[m.end():]
    if re.search(r"\$\{|\$ARGUMENTS|\$\d", body):
        problems.append("본문에 ${…} · $ARGUMENTS · $숫자 를 쓰면 Claude Code가 바꿔 버려요")
    if len(body.splitlines()) > 500:
        problems.append("SKILL.md 본문은 500줄 이하로")
    return problems


def skill_files(app_html):
    files = {}
    for p in sorted(SKILL.rglob("*")):
        rel = p.relative_to(SKILL).as_posix()
        if not p.is_file() or "__pycache__" in rel or rel.endswith((".pyc", ".DS_Store")):
            continue
        files[rel] = p.read_bytes()
    files["assets/app.html"] = app_html.encode("utf-8")
    return dict(sorted(files.items()))


def make_zip(files):
    """언제 만들어도 같은 바이트가 나오게 (시각 · 차례 · 권한을 고정)."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel, data in files.items():
            info = zipfile.ZipInfo(SKILL.name + "/" + rel, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = (0o755 if rel.startswith("scripts/") else 0o644) << 16
            z.writestr(info, data)
    return buf.getvalue()


def zip_contents(path):
    if not path.exists():
        return None
    with zipfile.ZipFile(path) as z:
        return {n: z.read(n) for n in z.namelist()}


def main():
    check = "--check" in sys.argv[1:]
    app_html = build_app()
    files = skill_files(app_html)
    problems = check_skill(files)
    if problems:
        print("스킬을 올리기 전에 고칠 것:\n- " + "\n- ".join(problems))
        return 1
    want = {SKILL.name + "/" + k: v for k, v in files.items()}
    if check:
        stale = []
        if not APP_OUT.exists() or APP_OUT.read_text(encoding="utf-8") != app_html:
            stale.append(APP_OUT.relative_to(ROOT).as_posix())
        if zip_contents(ZIP_OUT) != want:
            stale.append(ZIP_OUT.relative_to(ROOT).as_posix())
        if stale:
            print("소스와 달라요: %s → python3 tools/build.py" % ", ".join(stale))
            return 1
        print("최신이에요 (앱 %d바이트 · 스킬 파일 %d개)" % (len(app_html.encode("utf-8")), len(files)))
        return 0
    APP_OUT.parent.mkdir(parents=True, exist_ok=True)
    APP_OUT.write_text(app_html, encoding="utf-8")
    ZIP_OUT.parent.mkdir(parents=True, exist_ok=True)
    ZIP_OUT.write_bytes(make_zip(files))
    print("%s (%d바이트)" % (APP_OUT.relative_to(ROOT).as_posix(), len(app_html.encode("utf-8"))))
    print("%s (%d바이트 · 파일 %d개)" % (ZIP_OUT.relative_to(ROOT).as_posix(), ZIP_OUT.stat().st_size, len(files)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
