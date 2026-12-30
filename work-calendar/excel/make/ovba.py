"""vbaProject.bin 만들기 — [MS-OVBA](VBA 묶음) + [MS-CFB](그것을 담는 복합 파일).

컴파일된 코드는 넣지 않는다. 엑셀은 _VBA_PROJECT의 버전이 0xFFFF이면 압축된 소스에서 다시 컴파일한다.
소스는 ASCII만 쓴다 — 한글은 통합 문서의 숨은 시트에 두고 읽어 온다 (코드 페이지가 다른 PC에서도 깨지지 않게).
"""
import struct

SECTOR, MINI, CUTOFF = 512, 64, 4096
FREE, END, FATSECT, NONE = 0xFFFFFFFF, 0xFFFFFFFE, 0xFFFFFFFD, 0xFFFFFFFF


# ── 압축 (MS-OVBA 2.4.1) ──
def compress(data: bytes) -> bytes:
    out = bytearray(b'\x01')
    for at in range(0, len(data), 4096):
        chunk = data[at:at + 4096]
        body = _tokens(chunk)
        if len(body) >= 4096:                                        # 줄지 않으면 그대로 (4096바이트로 채워서)
            body = chunk.ljust(4096, b'\0')
            out += struct.pack('<H', 0x3000 | (4096 + 2 - 3))
        else:
            out += struct.pack('<H', 0xB000 | (len(body) + 2 - 3))
        out += body
    return bytes(out)


def _tokens(chunk: bytes) -> bytes:
    out, pos, seen = bytearray(), 0, {}
    while pos < len(chunk):
        flag, group = 0, bytearray()
        for bit in range(8):
            if pos >= len(chunk):
                break
            bits = max(4, (pos - 1).bit_length()) if pos else 4      # 거리를 적는 데 쓸 비트 수
            longest = (0xFFFF >> bits) + 3
            best, back = 0, 0
            for start in reversed(seen.get(chunk[pos:pos + 3], ())):
                n = 0
                while pos + n < len(chunk) and n < longest and chunk[start + n] == chunk[pos + n]:
                    n += 1
                if n > best:
                    best, back = n, pos - start
                    if n == longest:
                        break
            step = 1
            if best >= 3:
                flag |= 1 << bit
                group += struct.pack('<H', ((back - 1) << (16 - bits)) | (best - 3))
                step = best
            else:
                group.append(chunk[pos])
            for k in range(pos, pos + step):
                seen.setdefault(chunk[k:k + 3], []).append(k)
            pos += step
        out.append(flag)
        out += group
    return bytes(out)


# ── 복합 파일 (MS-CFB, 512바이트 섹터) ──
def compound(tree: dict) -> bytes:
    """tree = {이름: 바이트 | {이름: …}}"""
    entries = [dict(name='Root Entry', kind=5, kids=None, data=b'')]

    def walk(node):
        ids = []
        for name, value in node.items():
            i = len(entries)
            entries.append(dict(name=name, kind=1 if isinstance(value, dict) else 2, kids=None, data=b'' if isinstance(value, dict) else value))
            ids.append(i)
            if isinstance(value, dict):
                entries[i]['kids'] = walk(value)
        return ids

    entries[0]['kids'] = walk(tree)
    for e in entries:
        e.update(left=NONE, right=NONE, child=NONE, color=1, start=0 if e['kind'] == 1 else END, size=len(e['data']))

    # 형제끼리는 이름 순서의 균형 잡힌 이진 트리 — 맨 아랫줄만 빨강이면 레드블랙 규칙을 지킨다
    def order(i):
        name = entries[i]['name']
        return len(name), name.upper()

    def build(ids, depth, deepest):
        if not ids:
            return NONE
        mid = len(ids) // 2
        e = entries[ids[mid]]
        e['color'] = 0 if depth == deepest and depth > 0 else 1
        e['left'], e['right'] = build(ids[:mid], depth + 1, deepest), build(ids[mid + 1:], depth + 1, deepest)
        return ids[mid]

    for e in entries:
        if e['kids']:
            ids = sorted(e['kids'], key=order)
            full = (len(ids) + 1) & len(ids) == 0                    # 꽉 찬 트리는 모두 검정
            e['child'] = build(ids, 0, -1 if full else len(ids).bit_length() - 1)

    fat, sectors, minifat, mini = [], [], [], bytearray()

    def store(data):
        first = len(sectors)
        count = (len(data) + SECTOR - 1) // SECTOR
        for k in range(count):
            sectors.append(data[k * SECTOR:(k + 1) * SECTOR].ljust(SECTOR, b'\0'))
            fat.append(first + k + 1 if k + 1 < count else END)
        return first if count else END

    for e in entries:
        if e['kind'] != 2 or not e['data']:
            continue
        if e['size'] < CUTOFF:
            e['start'] = len(minifat)
            count = (e['size'] + MINI - 1) // MINI
            minifat += [e['start'] + k + 1 if k + 1 < count else END for k in range(count)]
            mini += e['data'].ljust(count * MINI, b'\0')
        else:
            e['start'] = store(e['data'])
    entries[0]['start'], entries[0]['size'] = store(bytes(mini)), len(mini)

    table = bytearray()
    for e in entries:
        name = e['name'].encode('utf-16le') + b'\0\0'
        table += struct.pack('<64sHBBIII16sIQQIQ', name, len(name), e['kind'], e['color'], e['left'], e['right'], e['child'], b'\0' * 16, 0, 0, 0, e['start'], e['size'])
    while len(table) % SECTOR:
        table += struct.pack('<64sHBBIII16sIQQIQ', b'', 0, 0, 0, NONE, NONE, NONE, b'\0' * 16, 0, 0, 0, 0, 0)
    dir_at = store(bytes(table))
    mf = b''.join(struct.pack('<I', x) for x in minifat)
    mf += b'\xff' * (-len(mf) % SECTOR)
    mf_at, mf_count = store(mf), len(mf) // SECTOR
    need = 1
    while need * (SECTOR // 4) < len(fat) + need:
        need += 1
    if need > 109:
        raise ValueError('VBA 묶음이 너무 큽니다')
    fat_at = len(sectors)
    fat += [FATSECT] * need
    fat += [FREE] * (need * (SECTOR // 4) - len(fat))
    raw = b''.join(struct.pack('<I', x) for x in fat)
    sectors += [raw[k:k + SECTOR] for k in range(0, len(raw), SECTOR)]
    difat = [fat_at + k for k in range(need)] + [FREE] * (109 - need)
    head = struct.pack('<8s16sHHHHH6sIIIIIIIII', b'\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1', b'\0' * 16, 0x3E, 3, 0xFFFE, 9, 6, b'\0' * 6, 0, need, dir_at, 0, CUTOFF, mf_at, mf_count, END, 0)
    return head + struct.pack('<109I', *difat) + b''.join(sectors)


# ── VBA 묶음 (MS-OVBA 2.3) ──
LIBS = [('stdole', r'*\G{00020430-0000-0000-C000-000000000046}#2.0#0#C:\Windows\System32\stdole2.tlb#OLE Automation'),
        ('Office', r'*\G{2DF8D04C-5BFA-101B-BDE5-00AA0044DE52}#2.0#0#C:\Program Files\Common Files\Microsoft Shared\OFFICE16\MSO.DLL#Microsoft Office 16.0 Object Library')]
DOC = {'workbook': '0{00020819-0000-0000-C000-000000000046}', 'sheet': '0{00020820-0000-0000-C000-000000000046}'}


def _rec(kind, data=b''):
    return struct.pack('<HI', kind, len(data)) + data


def _directory(modules):
    d = _rec(0x01, struct.pack('<I', 3)) + _rec(0x02, struct.pack('<I', 0x409)) + _rec(0x14, struct.pack('<I', 0x409))
    d += _rec(0x03, struct.pack('<H', 1252)) + _rec(0x04, b'VBAProject') + _rec(0x05) + _rec(0x40) + _rec(0x06) + _rec(0x3D)
    d += _rec(0x07, struct.pack('<I', 0)) + _rec(0x08, struct.pack('<I', 0)) + struct.pack('<HIIH', 0x09, 4, 0x6C31A725, 5) + _rec(0x0C) + _rec(0x3C)
    for name, lib in LIBS:
        lib = lib.encode('ascii')
        d += _rec(0x16, name.encode()) + _rec(0x3E, name.encode('utf-16le')) + _rec(0x0D, struct.pack('<I', len(lib)) + lib + b'\0' * 6)
    d += _rec(0x0F, struct.pack('<H', len(modules))) + _rec(0x13, b'\xff\xff')
    for name, kind, _ in modules:
        a, u = name.encode('ascii'), name.encode('utf-16le')
        d += _rec(0x19, a) + _rec(0x47, u) + _rec(0x1A, a) + _rec(0x32, u) + _rec(0x1C) + _rec(0x48)
        d += _rec(0x31, struct.pack('<I', 0)) + _rec(0x1E, struct.pack('<I', 0)) + _rec(0x2C, b'\xff\xff') + _rec(0x21 if kind == 'module' else 0x22) + _rec(0x2B)
    return d + _rec(0x10)


def _source(name, kind, text):
    head = f'Attribute VB_Name = "{name}"\r\n'
    if kind != 'module':
        head += f'Attribute VB_Base = "{DOC[kind]}"\r\n' + ''.join(f'Attribute VB_{k} = {v}\r\n' for k, v in
                (('GlobalNameSpace', 'False'), ('Creatable', 'False'), ('PredeclaredId', 'True'), ('Exposed', 'True'), ('TemplateDerived', 'False'), ('Customizable', 'True')))
    text = '\r\n'.join(line.rstrip() for line in text.strip('\n').splitlines()) + '\r\n' if text.strip() else ''
    return (head + text).encode('ascii')


def _hidden(data, guid, seed):
    """PROJECT의 CMG · DPB · GC (2.4.3.2) — 열쇠는 프로젝트 번호의 글자를 모두 더한 값"""
    key = sum(guid.encode()) & 255
    out, last, e1, e2 = [seed, seed ^ 2, seed ^ key], key, seed ^ key, seed ^ 2
    for b in bytes((seed & 6) // 2) + struct.pack('<I', len(data)) + data:
        x = b ^ ((e2 + last) & 255)
        e2, e1, last = e1, x, b
        out.append(x)
    return bytes(out).hex().upper()


def project(modules) -> bytes:
    """modules = [(이름, 'workbook' | 'sheet' | 'module', 소스)] — 통합 문서 모듈이 맨 앞"""
    guid = '{5B1F6C52-3D0E-4C1B-9C55-7A6D2E8F4B10}'
    info = [f'ID="{guid}"']
    info += [f'Document={n}/&H00000000' if k != 'module' else f'Module={n}' for n, k, _ in modules]
    info += ['Name="VBAProject"', 'HelpContextID="0"', 'VersionCompatible32="393222000"', f'CMG="{_hidden(bytes(4), guid, 0xDF)}"', f'DPB="{_hidden(bytes(1), guid, 0xBE)}"', f'GC="{_hidden(bytes([255]), guid, 0x9D)}"', '',      # 보호하지 않음 · 암호 없음 · 보임
             '[Host Extender Info]', '&H00000001={3832D640-CF90-11CF-8E43-00A0C911005A};VBE;&H00000000', '', '[Workspace]']
    info += [f'{n}=0, 0, 0, 0, C' for n, _, _ in modules]
    names = b''.join(n.encode('ascii') + b'\0' + n.encode('utf-16le') + b'\0\0' for n, _, _ in modules) + b'\0\0'
    vba = {n: compress(_source(n, k, s)) for n, k, s in modules}
    vba['_VBA_PROJECT'] = b'\xCC\x61\xFF\xFF\x00\x00\x00'
    vba['dir'] = compress(_directory(modules))
    return compound({'VBA': vba, 'PROJECT': ('\r\n'.join(info) + '\r\n').encode('ascii'), 'PROJECTwm': names})
