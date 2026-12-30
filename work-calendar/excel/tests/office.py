"""LibreOffice로 시험용 통합 문서를 열어 매크로를 돌린다 (진짜 엑셀 대신 쓰는 것이라 완전히 같지는 않다)"""
import pathlib
import subprocess
import sys
import tempfile
import time

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import build                                                          # noqa: E402

import uno                                                            # noqa: E402
from com.sun.star.beans import PropertyValue                          # noqa: E402


def prop(name, value):
    p = PropertyValue()
    p.Name, p.Value = name, value
    return p


def shapes():
    """modShape를 LibreOffice에 맞게 — Shape라는 형이 없고, 무엇을 바꾸었는지도 적어 둔다 (TestMarks)"""
    s = (HERE.parent / 'vba' / 'modShape.bas').read_text('ascii').replace(' As Shape', ' As Object')
    for what, bit in (('mObj(k).Fill.ForeColor.RGB = c', 1), ('mObj(k).Fill.Transparency = clear', 1), ('mObj(k).Line.ForeColor.RGB = c', 2), ('DrawCorner mObj(k)', 4), ('DrawText mObj(k)', 8), ('DrawInk mObj(k)', 8), ('DrawBold mObj(k)', 8),
                      ('DrawStrike mObj(k)', 8), ('DrawTop mObj(k)', 8)):
        if s.count(what) != 1:
            raise ValueError('modShape에 없거나 여러 번 나온다: ' + what)
        s = s.replace(what, f'gMark(k) = gMark(k) Or {bit}\n        {what}')
    return s


class Office:
    """with Office(port) as o: o.call('TestRead', …)"""

    def __init__(self, port=2100, book=None):
        self.port, self.tmp = port, tempfile.TemporaryDirectory(prefix='workcal-')
        self.book = pathlib.Path(book) if book else pathlib.Path(self.tmp.name) / 'test.xlsm'
        if not book:
            swap = {'modDraw': (HERE / 'modDraw_lo.bas').read_text('ascii'),
                    'modShape': shapes()}
            build.build(self.book, extra=[('modTest', 'module', (HERE / 'modTest.bas').read_text('ascii'))], swap=swap)

    def __enter__(self):
        self.proc = subprocess.Popen(['soffice', '--headless', '--norestore', '--nologo', '--nodefault', f'-env:UserInstallation=file://{self.tmp.name}/profile', f'--accept=socket,host=127.0.0.1,port={self.port};urp;'],
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        ctx = uno.getComponentContext()
        find = ctx.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', ctx)
        for _ in range(160):
            try:
                self.ctx = find.resolve(f'uno:socket,host=127.0.0.1,port={self.port};urp;StarOffice.ComponentContext')
                break
            except Exception:
                time.sleep(.25)
        self.desk = self.ctx.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop', self.ctx)
        self.open()
        return self

    def open(self, path=None):
        self.doc = self.desk.loadComponentFromURL('file://' + str(path or self.book), '_blank', 0, (prop('Hidden', True), prop('MacroExecutionMode', 4)))

    def call(self, name, *args, module='modTest'):
        return self.doc.ScriptProvider.getScript(f'vnd.sun.star.script:VBAProject.{module}.{name}?language=Basic&location=document').invoke(args, (), ())[0]

    def __exit__(self, *_):
        try:
            self.doc.close(True)
        except Exception:
            pass
        try:
            self.desk.terminate()
        except Exception:
            pass
        try:
            self.proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        self.tmp.cleanup()
