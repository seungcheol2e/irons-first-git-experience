"""장면 시험 — 사람이 누르고 적는 순서대로 조작한 뒤 화면과 시트를 본다 → scenes.txt

  python3 excel/tests/scenes.py [이름 일부 …] [-v 화면에 나온 것을 모두 보이기]
여러 LibreOffice를 한꺼번에 띄워 나누어 돌린다. {dir}은 그때그때 만드는 빈 폴더로, import.csv와 note.txt가 들어 있다.
"""
import concurrent.futures as cf
import os
import pathlib
import re
import shutil
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
NOW = 46386 + (10 * 60 + 52) / 1440                                   # 2026-12-30 수요일 10:52
WRONG = ('TROUBLE', 'HIDDEN', 'NO SHAPE', 'NO TEXT', 'LOCKED', 'ERR')


def read(path=HERE / 'scenes.txt'):
    """# 이름 · 조작 한 줄씩 · 그 아래 두 칸 들여서 기대하는 것 (= 똑같은 줄, ~ 들어 있는 글, ! 없어야 하는 글, 여럿이면 ¦ 로 잇는다)"""
    out = []
    for n, line in enumerate(path.read_text('utf-8').split('\n'), 1):
        if line.startswith('# '):
            out.append(dict(name=line[2:].strip(), steps=[], want=[]))
        elif line.startswith('  '):
            out[-1]['want'] += [(len(out[-1]['steps']) - 1, line[2], x, n) for x in line[4:].split(' ¦ ')]
        elif line.strip() and not line.startswith('//'):
            out[-1]['steps'].append(line)
    return out


def play(o, scene, folder):
    """→ (걸린 것들, 단계마다 나온 줄)"""
    text = o.call('TestPlay', NOW, '\n'.join(scene['steps']).replace('{dir}', folder).replace('⏎', '\x1e').replace('⇥', '\x1d')).replace('\r\n', '\n')
    parts = re.split(r'^@ (\d+)\n', text, flags=re.M)
    said = {int(parts[i]): parts[i + 1].split('\n')[:-1] for i in range(1, len(parts), 2)}
    bad = ['시작하자마자: ' + parts[0]] if parts[0].strip() else []
    for k, step in enumerate(scene['steps']):
        if k not in said:
            bad.append(f'여기까지 오지 못함: {step}')
            break
        ok = [w[2] for w in scene['want'] if w[0] == k]
        bad += [f'{step} → {x}' for x in said[k] if x.startswith(WRONG) and x not in ok]
    for k, how, want, n in scene['want']:
        lines = said.get(k, [])
        hit = want in lines if how == '=' else any(want in x for x in lines)
        if hit == (how == '!'):
            bad.append(f'scenes.txt:{n} {scene["steps"][k]} → {how} {want}')
    return bad, said


def marks(o, drawn):
    """매크로가 바꾼 것(칠 · 선 · 둥근 모서리 · 글)이 그 도형에 정말 있는가 — 엑셀에서는 없는 것을 바꾸면 모양이 깨진다"""
    out = []
    for line in o.call('TestMarks').split('\n')[:-1]:
        name, bits = line.split(' ')
        i, bits = drawn[name], int(bits)
        for bit, what, fine in ((1, '칠', isinstance(i['fill'], (str, tuple))), (2, '선', i['line'] is not None), (4, '둥근 모서리', 'roundRect' in i['geom']), (8, '글', i['text'] is not None)):
            if bits & bit and not fine:
                out.append(f'{name}: 없는 {what}을(를) 바꾼다')
    return out


def job(scenes):
    from office import Office
    from make import design
    drawn, out = {i['name']: i for i in design.calendar().items}, []
    with Office() as o, tempfile.TemporaryDirectory() as folder:
        (pathlib.Path(o.tmp.name) / 'test 백업').mkdir()               # 폴더를 처음 만들었다는 말이 아무 장면에나 끼어들지 않게
        shutil.copy(HERE / 'import.csv', folder)
        (pathlib.Path(folder) / 'note.txt').write_text('회의 때 나온 이야기를\n적어 둔 글\n', 'utf-8')
        for k, s in enumerate(scenes):
            if k:
                o.doc.close(True)
                o.open()
            bad, said = play(o, s, folder)
            out.append((s['name'], bad + marks(o, drawn), said, s['steps']))
    return out


def run(names=(), loud=False, workers=None):
    scenes = [s for s in read() if not names or any(n in s['name'] for n in names)]
    workers = min(workers or max(1, (os.cpu_count() or 2)), len(scenes)) or 1
    done, wrong = [], 0
    with cf.ProcessPoolExecutor(workers) as pool:
        for r in cf.as_completed([pool.submit(job, scenes[w::workers]) for w in range(workers)]):
            done += r.result()
    order = {s['name']: k for k, s in enumerate(scenes)}
    for name, bad, said, steps in sorted(done, key=lambda d: order[d[0]]):
        wrong += bool(bad)
        print(('✗ ' if bad else '✓ ') + name)
        for b in bad:
            print('    ' + b)
        if loud:
            for k, step in enumerate(steps):
                print('  › ' + step, *('      ' + x for x in said.get(k, [])), sep='\n')
    print(f'장면 {len(done) - wrong}/{len(done)}')
    return wrong


if __name__ == '__main__':
    sys.exit(bool(run([a for a in sys.argv[1:] if not a.startswith('-')], '-v' in sys.argv)))
