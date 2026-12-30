"""같은가 — 웹앱의 로직(js/)을 정답으로 삼아 매크로의 답과 견준다 (문제와 답은 expect.mjs가 만든다)

  python3 excel/tests/same.py [글 여러줄 날짜 미루기 일정 고치기 시트 파일 예시 중 몇] [--part 1/4 글을 넷으로 나눈 첫째만] [--all 글을 빠짐없이]
글은 한 줄 읽는 데 0.1초쯤 걸려서, 따로 말하지 않으면 글과 여러 줄은 다섯에 하나만 고르게 뽑아 본다.
"""
import concurrent.futures as cf
import json
import os
import pathlib
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent


def lines(text):
    return text.split('\n')[:-1]


def compare(name, got, want, ask=None):
    """→ (이름, 맞은 수, 모두, 다른 것들)"""
    bad = [(ask[i] if ask else str(i), g, w) for i, (g, w) in enumerate(zip(got, want)) if g != w]
    if len(got) != len(want):
        bad.insert(0, ('개수', str(len(got)), str(len(want))))
    return name, len(want) - len(bad), len(want), bad


def ask_read(o, x, part, parts):
    out = []
    for day, r in x['read'].items():
        ask, want, got = r['lines'][part::parts], r['want'][part::parts], []
        for k in range(0, len(ask), 50):
            got += lines(o.call('TestRead', r['now'], '\n'.join(a.replace('\n', ' ') for a in ask[k:k + 50])))
        out.append(compare('글 ' + day, got, want, ask))
    return out


def ask_many(o, x, part, parts):
    some = x['many'][part::parts]
    return [compare('여러 줄', [o.call('TestLines', x['now'], s['base'], s['text']) for s in some], [s['want'] for s in some], [s['text'] for s in some])]


def ask_dates(o, x):
    return [compare('날짜', lines(o.call('TestDates', x['now'])), x['dates'])]


def ask_later(o, x):
    return [compare('미루기 ' + day, lines(o.call('TestLater', r['now'])), r['want']) for day, r in x['later'].items()]


def ask_items(o, x):
    every = '\n'.join(x['items'])
    out = [compare('일정', lines(o.call('TestItems', x['now'], every)), x['itemsWant'])]
    return out + [compare('일정 펼치기 ' + s['a'], lines(o.call('TestDays', x['now'], every, s['a'], s['b'])), s['want']) for s in x['spans']]


def ask_edits(o, x):
    ask = ['\t'.join([e['kind'], str(e['scope']), e['on'], e['item'], e['next']]) for e in x['edits']]
    return [compare('고치기', lines(o.call('TestEdits', x['now'], '\n'.join(ask))), [''.join('\t' + w for w in e['want']) for e in x['edits']], ask)]


def ask_sheet(o, x):
    some = x['items'][:120]
    return [compare('시트에 썼다 읽기', lines(o.call('TestSheet', x['now'], '\n'.join(some))), ['start 0', *some, f'end {len(some)} bad 0'])]


def ask_file(o, x):
    with tempfile.TemporaryDirectory() as folder:
        a, b = pathlib.Path(folder) / 'in.csv', pathlib.Path(folder) / 'out.csv'
        a.write_text(x['csv'], 'utf-8', newline='')
        got = lines(o.call('TestImport', x['now'], str(a), 1))
        out = [compare('파일 가져오기', sorted(got[2:]), sorted(x['csvItems']))]
        o.doc.close(True)
        o.open()
        o.call('TestExport', x['now'], str(a), str(b))
        with open(b, encoding='utf-8', newline='') as f:
            return out + [compare('파일 내보내기', f.read().split('\r\n'), x['csv'].split('\r\n'))]


def ask_sample(o, x):
    return [compare('예시', lines(o.call('TestSample', x['now'])), x['sample'])]


ASK = {'글': ask_read, '여러줄': ask_many, '날짜': ask_dates, '미루기': ask_later, '일정': ask_items, '고치기': ask_edits, '시트': ask_sheet, '파일': ask_file, '예시': ask_sample}


def job(answers, todo):
    from office import Office
    x, out = json.loads(pathlib.Path(answers).read_text('utf-8')), []
    with Office() as o:
        for k, (what, *more) in enumerate(todo):
            if k:
                o.doc.close(True)
                o.open()
            out += ASK[what](o, x, *more)
    return out


def main(args):
    names = [a for a in args if a in ASK] or list(ASK)
    n = os.cpu_count() or 2
    every, first = (1, 0) if '--all' in args else (5, 0)
    if '--part' in args:
        first, every = (int(v) for v in args[args.index('--part') + 1].split('/'))
        first -= 1
    jobs = [[(what, first + every * w, every * n) for what in ('글', '여러줄') if what in names] for w in range(n)]
    for k, what in enumerate(a for a in names if a not in ('글', '여러줄')):
        jobs[k % n].append((what,))
    with tempfile.TemporaryDirectory() as folder, cf.ProcessPoolExecutor(n) as pool:
        answers = pathlib.Path(folder) / 'answers.json'
        subprocess.run(['node', str(HERE / 'expect.mjs'), str(answers)], check=True, stdout=subprocess.DEVNULL)
        done = {}
        for r in cf.as_completed([pool.submit(job, str(answers), j) for j in jobs if j]):
            for name, ok, total, bad in r.result():
                a, b, c = done.get(name, (0, 0, []))
                done[name] = a + ok, b + total, c + bad
    for name in sorted(done):
        ok, total, bad = done[name]
        print(('✗ ' if bad else '✓ ') + f'{name} {ok}/{total}')
        for ask, got, want in bad[:12]:
            print(f'    {ask!r}\n      매크로 {got}\n      웹앱   {want}')
    return any(bad for _, _, bad in done.values())


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
