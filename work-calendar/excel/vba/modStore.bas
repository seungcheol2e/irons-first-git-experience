Option Explicit
' Where everything is kept: items on the data sheet (one row each), choices, categories and holidays on the settings sheet.
' Both sheets are ordinary tables that people may edit; whatever is found there is read with care.

Public Const SH_CAL As Long = 1          ' see SheetAt
Public Const SH_DATA As Long = 2
Public Const SH_SET As Long = 3
Public Const SH_MANY As Long = 4
Public Const HEAD_ROW As Long = 4        ' of the data sheet

Public gAccent As Long                   ' 0 blue, 1 green
Public gFirst As Long                    ' first day of the week: 0 Sunday, 1 Monday
Public gWeekNo As Boolean
Public gWork1 As Long                    ' working hours, in minutes
Public gWork2 As Long
Public gAuto As Boolean                  ' save the file after every change
Public gSample As Boolean                ' only examples are shown, nothing is written
Public gBad As Long                      ' rows of the data sheet that could not be read
Public gStale As Boolean                 ' a sheet was edited: read again before drawing
Public gQuiet As Boolean                 ' our own writing, not the user's
Public gLoads As Long                    ' how often everything was read
Public CatColor(1 To 12) As String

Private mCol(1 To 17) As Long            ' column of each field on the data sheet, 0 = not there
Private mLast As Long                    ' last row in use
Private mNew() As String                 ' ids that did not exist
Private mNewN As Long

' The n-th sheet of the file as it was made, even when its tab was moved or renamed since
Public Function SheetAt(ByVal n As Long) As Worksheet
    Dim ws As Worksheet
    For Each ws In ThisWorkbook.Worksheets
        If ws.CodeName = "Sheet" & n Then
            Set SheetAt = ws
            Exit Function
        End If
    Next ws
    Set ws = ThisWorkbook.Worksheets(n)
    If Left$(ws.CodeName, 5) = "Sheet" Then Err.Raise 1000, , Msg("ui.nosheet")
    Set SheetAt = ws
End Function

Public Function DataSheet() As Worksheet
    Set DataSheet = SheetAt(SH_DATA)
End Function

' ---- reading ----
Public Sub LoadAll()
    LoadSettings
    LoadItems
    gLoads = gLoads + 1
    gStale = False
End Sub

Public Sub LoadSettings()
    Dim ws As Worksheet, v As Variant, r As Long, name As String, c As Long, key As String
    Set ws = SheetAt(SH_SET)
    v = ws.Range("C6:C11").Value2
    gAccent = 0
    If CellText(v(1, 1)) = Piece("accents", 1) Then gAccent = 1
    gFirst = 0
    If Left$(CellText(v(2, 1)), 1) = DowText(1) Then gFirst = 1
    gWeekNo = (CellText(v(3, 1)) <> Msg("off"))
    gWork1 = CellMin(v(4, 1))
    gWork2 = CellMin(v(5, 1))
    If gWork1 < 0 Or gWork2 <= gWork1 Then
        gWork1 = 540
        gWork2 = 1080
    End If
    gAuto = (CellText(v(6, 1)) <> Msg("off"))
    v = ws.Range("E6:H17").Value2
    CatN = 0
    For r = 1 To 12
        name = OneLine(CellText(v(r, 1)), 12)
        If name <> "" And CatByName(name) = 0 Then
            key = CellText(v(r, 4))
            If key = "" Or CatIndex(key) > 0 Then      ' a new line, or a copied one: give it a key
                key = NewId()
                gQuiet = True
                ws.Cells(5 + r, 8).Value = key
                gQuiet = False
            End If
            CatN = CatN + 1
            CatId(CatN) = key
            CatName(CatN) = name
            CatColor(CatN) = CellText(v(r, 2))
            CatRgb(CatN) = ColorOf(CatColor(CatN))
        End If
    Next r
    If CatN = 0 Then
        For c = 0 To 5
            CatN = c + 1
            CatId(CatN) = Piece("cat.ids", c)
            CatName(CatN) = Piece("cat.names", c)
            CatColor(CatN) = Piece("cat.colors", c)
            CatRgb(CatN) = ColorOf(CatColor(CatN))
        Next c
    End If
    v = ws.Range("I6:J" & MaxL(LastRow(ws), 7)).Value2
    LoadHolidays v
End Sub

Private Function CatIndex(ByVal key As String) As Long
    Dim c As Long
    For c = 1 To CatN
        If CatId(c) = key Then CatIndex = c
    Next c
End Function

' "name=RRGGBB|..." -> the colour; an unknown name is grey
Public Function ColorOf(ByVal name As String) As Long
    Dim p As Long, s As String
    s = "|" & RawText("colors") & "|"
    p = 0
    If name <> "" Then p = InStr(s, "|" & name & "=")
    If p = 0 Then
        ColorOf = RGB(122, 122, 128)
    Else
        ColorOf = Hex6(Mid$(s, p + Len(name) + 2, 6))
    End If
End Function

Public Function Hex6(ByVal s As String) As Long
    Hex6 = RGB(HexByte(Mid$(s, 1, 2)), HexByte(Mid$(s, 3, 2)), HexByte(Mid$(s, 5, 2)))
End Function

Private Function HexByte(ByVal s As String) As Long
    HexByte = (InStr("0123456789ABCDEF", Left$(s, 1)) - 1) * 16 + InStr("0123456789ABCDEF", Right$(s, 1)) - 1
End Function

Public Function CellText(ByVal v As Variant) As String
    If IsError(v) Or IsEmpty(v) Or IsNull(v) Then Exit Function
    CellText = Trim$(CStr(v))
End Function

Private Function LastRow(ByVal ws As Worksheet) As Long
    LastRow = MinL(ws.UsedRange.Row + ws.UsedRange.Rows.Count - 1, 20000)
End Function

' The last row of the data sheet that holds something
Private Function LastUsed(ByVal ws As Worksheet) As Long
    Dim r As Long
    r = MaxL(LastRow(ws), HEAD_ROW)
    Do While r > HEAD_ROW
        If ws.Application.CountA(ws.Rows(r)) > 0 Then Exit Do
        r = r - 1
    Loop
    LastUsed = r
End Function

' The category of that name; a new name is added to the settings while there is room
Public Function CatFor(ByVal name As String, ByVal color As String) As Long
    Dim c As Long, r As Long, ws As Worksheet
    name = OneLine(name, 12)
    c = CatByName(name)
    If c = 0 And name <> "" And CatN < 12 Then
        Set ws = SheetAt(SH_SET)
        For r = 6 To 17
            If c = 0 And CellText(ws.Cells(r, 5).Value2) = "" Then c = r
        Next r
        If c > 0 Then
            If color = "" Then color = Piece("cat.colors", 5)
            CatN = CatN + 1
            CatId(CatN) = NewId()
            CatName(CatN) = name
            CatColor(CatN) = color
            CatRgb(CatN) = ColorOf(color)
            gQuiet = True
            ws.Cells(c, 5).Value = name
            ws.Cells(c, 6).Value = color
            ws.Cells(c, 8).Value = CatId(CatN)
            gQuiet = False
            c = CatN
        End If
    End If
    If c = 0 Then c = CatN
    CatFor = c
End Function

Public Sub LoadItems()
    Dim ws As Worksheet, v As Variant, f(1 To 17) As Variant, r As Long, k As Long, i As Long, wide As Long, seen As Collection, had As Boolean
    ClearItems
    gBad = 0
    gSample = False
    Set ws = DataSheet()
    FindColumns ws
    mLast = LastUsed(ws)
    If mCol(2) > 0 And mCol(5) > 0 And mLast > HEAD_ROW Then
        For k = 1 To 17
            wide = MaxL(wide, mCol(k))
        Next k
        v = ws.Range(ws.Cells(HEAD_ROW, 1), ws.Cells(mLast, wide)).Value2
        Set seen = New Collection
        For r = 2 To UBound(v, 1)
            For k = 1 To 17
                f(k) = Empty
                If mCol(k) > 0 Then f(k) = v(r, mCol(k))
            Next k
            If CellText(f(2)) <> "" Or CellText(f(5)) <> "" Then
                i = NewSlot()
                If FromCells(f, i, "") Then
                    It(i).row = HEAD_ROW + r - 1
                    had = Remember(seen, It(i).id)
                    If had Or CellText(f(16)) <> It(i).id Then      ' no id yet, or a copied row
                        If had Then It(i).id = NewId()
                        Remember seen, It(i).id
                        gQuiet = True
                        If mCol(16) > 0 Then ws.Cells(It(i).row, mCol(16)).Value = It(i).id
                        gQuiet = False
                    End If
                Else
                    ItN = ItN - 1
                    gBad = gBad + 1
                End If
            End If
        Next r
    End If
    If ItN = 0 And gBad = 0 And ThisWorkbook.Worksheets("_APP").Range("K1").Value2 <> 1 Then MakeSample
End Sub

' True when the key was there already
Private Function Remember(ByVal seen As Collection, ByVal key As String) As Boolean
    On Error GoTo known
    seen.Add True, key
    Exit Function
known:
    Remember = True
End Function

' The columns are found by their names, so they may be moved
Private Sub FindColumns(ByVal ws As Worksheet)
    Dim v As Variant, k As Long, c As Long
    v = ws.Range(ws.Cells(HEAD_ROW, 1), ws.Cells(HEAD_ROW, 40)).Value2
    For k = 1 To 17
        mCol(k) = 0
        For c = 40 To 1 Step -1
            If Replace(CellText(v(1, c)), " ", "") = Piece("heads", k - 1) Then mCol(k) = c
        Next c
    Next k
End Sub

' One row (of the sheet or of a file) -> slot i. False: it has no title or no day
Public Function FromCells(ByRef f() As Variant, ByVal i As Long, ByVal color As String) As Boolean
    Dim s As String, k As Long, c As Long
    It(i).todo = (InStr(Replace(CellText(f(1)), " ", ""), Msg("todo.key")) > 0)
    It(i).title = Plain(f(2))
    It(i).cat = CatId(CatFor(CellText(f(3)), color))
    It(i).d1 = CellDay(f(5))
    It(i).t1 = CellMin(f(6))
    It(i).d2 = CellDay(f(7))
    If It(i).d2 = 0 Then It(i).d2 = It(i).d1
    It(i).t2 = CellMin(f(8))
    It(i).allDay = (It(i).t1 < 0 Or IsYes(f(4)))
    s = Replace(CellText(f(9)), " ", "")
    It(i).rep = 0
    If s <> "" Then It(i).rep = PieceNo("repeats", s) + 1
    s = CellText(f(10))
    It(i).days = 0
    For k = 1 To Len(s)
        c = InStr(RawText("dow"), Mid$(s, k, 1)) - 1
        If c >= 0 Then
            If Not HasBit(It(i).days, c) Then It(i).days = It(i).days + Bit(c)
        End If
    Next k
    It(i).till = CellDay(f(11))
    It(i).skip = DaysIn1(f(12))
    It(i).place = Plain(f(13))
    It(i).memo = Plain(f(14))
    It(i).done = DaysIn1(f(15))
    If It(i).todo And It(i).done = "" And IsYes(f(15)) Then It(i).done = CStr(It(i).d1)
    It(i).id = CellText(f(16))
    It(i).stamp = CellStamp(f(17))
    If Normalize(i) Then FromCells = (It(i).title <> "")
End Function

Private Function IsYes(ByVal v As Variant) As Boolean
    Dim s As String
    s = UCase$(CellText(v))
    If s = "" Then Exit Function
    IsYes = (InStr("|" & RawText("yes") & "|", "|" & s & "|") > 0)
End Function

' Text as it was typed: without the mark that keeps "=..." from becoming a formula
Public Function Plain(ByVal v As Variant) As String
    Dim s As String, k As Long
    If IsError(v) Or IsEmpty(v) Or IsNull(v) Then Exit Function
    s = CStr(v)
    k = 1
    Do While Mid$(s, k, 1) = "'"
        k = k + 1
    Loop
    If k > 1 Then
        If InStr("=+-@" & vbTab, Mid$(s, k, 1)) > 0 And k <= Len(s) Then s = Mid$(s, 2)
    End If
    Plain = Trim$(s)
End Function

Public Function Guarded(ByVal s As String) As String
    Dim k As Long
    k = 1
    Do While Mid$(s, k, 1) = "'"
        k = k + 1
    Loop
    Guarded = s
    If k <= Len(s) Then
        If InStr("=+-@" & vbTab, Mid$(s, k, 1)) > 0 Then Guarded = "'" & s
    End If
End Function

' "2026-12-30 2027-01-06" (a single date may be a real date cell) -> " 46386 46393 "
Private Function DaysIn1(ByVal v As Variant) As String
    Dim p As Variant, k As Long, n As Long, s As String
    If IsError(v) Or IsEmpty(v) Then Exit Function
    If VarType(v) <> vbString Then
        n = CellDay(v)
        If n > 0 Then DaysIn1 = " " & CStr(n) & " "
        Exit Function
    End If
    s = OneLine(Replace(Replace(CStr(v), ",", " "), ";", " "), 32000)
    If s = "" Then Exit Function
    p = Split(s, " ")
    For k = 0 To UBound(p)
        n = CellDay(p(k))
        If n > 0 Then DaysIn1 = DaysIn1 & " " & CStr(n)
    Next k
    DaysIn1 = DayList(DaysIn1)
End Function

Public Function IsoDays(ByVal list As String) As String
    Dim p As Variant, k As Long
    If list = "" Then Exit Function
    p = Split(Trim$(list), " ")
    For k = 0 To UBound(p)
        If k > 0 Then IsoDays = IsoDays & " "
        IsoDays = IsoDays & Iso(CLng(p(k)))
    Next k
End Function

Private Function CellStamp(ByVal v As Variant) As Double
    Dim s As String, p As Long, t As Long
    If IsError(v) Or IsEmpty(v) Then Exit Function
    If VarType(v) <> vbString Then
        If IsNumeric(v) Or VarType(v) = vbDate Then CellStamp = CDbl(v)
        Exit Function
    End If
    s = Trim$(v)
    CellStamp = CellDay(s)
    p = InStr(s, " ")
    If CellStamp > 0 And p > 0 Then
        s = Mid$(s, p + 1)
        t = MinOf(s)
        If t >= 0 Then CellStamp = CellStamp + t / 1440 + Val(Mid$(s, Len(s) - 1)) / 86400
    End If
End Function

' ---- writing ---- one item -> its row
Private Sub WriteItem(ByVal i As Long)
    Dim ws As Worksheet, r As Long, s As String
    Set ws = DataSheet()
    r = It(i).row
    gQuiet = True
    s = Msg("kind.event")
    If It(i).todo Then s = Msg("kind.todo")
    PutCell ws, r, 1, s
    PutCell ws, r, 2, Guarded(It(i).title)
    PutCell ws, r, 3, CatName(CatNo(It(i).cat))
    s = ""
    If It(i).allDay And Not It(i).todo Then s = "Y"
    PutCell ws, r, 4, s
    PutCell ws, r, 5, It(i).d1
    PutTime ws, r, 6, It(i).t1
    PutDay ws, r, 7, IIf(It(i).todo, 0, It(i).d2)
    PutTime ws, r, 8, It(i).t2
    s = ""
    If It(i).rep > 0 Then s = Piece("repeats", It(i).rep - 1)
    PutCell ws, r, 9, s
    PutCell ws, r, 10, DayLetters(It(i).days)
    PutDay ws, r, 11, It(i).till
    PutCell ws, r, 12, IsoDays(It(i).skip)
    PutCell ws, r, 13, Guarded(It(i).place)
    PutCell ws, r, 14, Guarded(It(i).memo)
    PutCell ws, r, 15, IsoDays(It(i).done)
    PutCell ws, r, 16, It(i).id
    PutCell ws, r, 17, It(i).stamp
    gQuiet = False
End Sub

Private Sub PutCell(ByVal ws As Worksheet, ByVal r As Long, ByVal k As Long, ByVal v As Variant)
    If mCol(k) = 0 Then Exit Sub
    If VarType(v) = vbString Then
        If v = "" Then
            If Not IsEmpty(ws.Cells(r, mCol(k)).Value2) Then ws.Cells(r, mCol(k)).ClearContents
            Exit Sub
        End If
    End If
    ws.Cells(r, mCol(k)).Value = v
End Sub

Private Sub PutTime(ByVal ws As Worksheet, ByVal r As Long, ByVal k As Long, ByVal t As Long)
    If t < 0 Then
        PutCell ws, r, k, ""
    Else
        PutCell ws, r, k, CDbl(t) / 1440#
    End If
End Sub

Private Sub PutDay(ByVal ws As Worksheet, ByVal r As Long, ByVal k As Long, ByVal n As Long)
    If n = 0 Then
        PutCell ws, r, k, ""
    Else
        PutCell ws, r, k, n
    End If
End Sub

Public Function DayLetters(ByVal days As Long) As String
    Dim w As Long
    For w = 1 To 7
        If HasBit(days, w Mod 7) Then DayLetters = DayLetters & DowText(w Mod 7)
    Next w
End Function

' Makes sure item i still stands in its row (someone may have moved rows while we were not looking)
Private Sub CheckRow(ByVal i As Long)
    Dim ws As Worksheet, r As Long, c As Long
    c = mCol(16)
    If c = 0 Or It(i).row = 0 Then Exit Sub
    Set ws = DataSheet()
    If CellText(ws.Cells(It(i).row, c).Value2) = It(i).id Then Exit Sub
    mLast = LastUsed(ws)
    For r = HEAD_ROW + 1 To mLast
        If CellText(ws.Cells(r, c).Value2) = It(i).id Then
            It(i).row = r
            Exit Sub
        End If
    Next r
    mLast = mLast + 1                    ' the row is gone: write it again at the end
    It(i).row = mLast
End Sub

' ---- called by the model ---- StartChange first, then any number of these
Public Sub StartChange()
    OldN = 0
    mNewN = 0
End Sub

Public Sub StoreKeep(ByVal i As Long)
    KeepOld i
End Sub

Public Sub StoreItem(ByVal i As Long)
    If gSample Then Exit Sub
    CheckRow i
    WriteItem i
End Sub

Public Sub StoreNew(ByVal i As Long)
    If mNewN = 0 Then
        ReDim mNew(1 To 20)
    ElseIf mNewN = UBound(mNew) Then
        ReDim Preserve mNew(1 To mNewN * 2)
    End If
    mNewN = mNewN + 1
    mNew(mNewN) = It(i).id
    If gSample Then
        It(i).row = ItN
    Else
        mLast = mLast + 1
        It(i).row = mLast
        WriteItem i
    End If
End Sub

' Takes item i out: the last one moves into its place
Public Sub StoreDrop(ByVal i As Long)
    Dim r As Long, k As Long
    If Not gSample Then
        CheckRow i
        r = It(i).row
        gQuiet = True
        DataSheet().Rows(r).Delete
        gQuiet = False
        mLast = mLast - 1
        For k = 1 To ItN
            If It(k).row > r Then It(k).row = It(k).row - 1
        Next k
    End If
    If i < ItN Then CopyItem ItN, i
    ItN = ItN - 1
End Sub

Public Function CanUndo() As Boolean
    CanUndo = (OldN + mNewN > 0)
End Function

Public Sub UndoChange()
    Dim k As Long, i As Long, r As Long, j As Long
    For k = mNewN To 1 Step -1
        i = FindId(mNew(k))
        If i > 0 Then StoreDrop i
    Next k
    For k = 1 To OldN
        i = FindId(Old(k).id)
        r = Old(k).row
        If i = 0 Then                    ' it was removed: open its row again
            i = NewSlot()
            If Not gSample Then
                If r > mLast + 1 Then r = mLast + 1
                gQuiet = True
                If r <= mLast Then DataSheet().Rows(r).Insert -4121, 1      ' (looking like the row below: above may be the headings)
                gQuiet = False
                mLast = mLast + 1
                For j = 1 To ItN
                    If It(j).row >= r Then It(j).row = It(j).row + 1
                Next j
            End If
        Else
            r = It(i).row
        End If
        BackOld k, i
        It(i).stamp = AppNow()
        It(i).row = r
        If Not gSample Then WriteItem i
    Next k
    OldN = 0
    mNewN = 0
End Sub

' ---- examples ---- shown until something real is written; they live in memory only
Private Sub MakeSample()
    Dim v As Variant, f As Variant, k As Long, i As Long, mon As Long, d As Long, j As Long
    ClearItems
    gSample = True
    mon = WeekStart(TodayNo(), 1)
    v = Split(RawText("samples"), vbLf)
    For k = 0 To UBound(v)
        f = Split(v(k), "|")             ' kind | title | category | day | start | end | days | repeat | weekdays | done | place | memo
        i = NewSlot()
        It(i).id = "s" & CStr(k + 1)
        It(i).row = k + 1
        It(i).todo = (f(0) = "t")
        It(i).title = f(1)
        It(i).cat = f(2)
        d = SampleDay(CStr(f(3)), mon)
        It(i).d1 = d
        It(i).d2 = d
        If f(6) <> "" Then It(i).d2 = d + CLng(f(6))
        It(i).t1 = MinOf(f(4))
        It(i).t2 = MinOf(f(5))
        It(i).allDay = (It(i).t1 < 0)
        If f(7) <> "" Then It(i).rep = CLng(f(7))
        If f(8) <> "" Then It(i).days = CLng(f(8))
        It(i).place = f(10)
        It(i).memo = f(11)
        If f(9) <> "" Then
            For j = 0 To 7
                If d + j * 7 < TodayNo() Then It(i).done = It(i).done & " " & CStr(d + j * 7)
            Next j
        End If
        Normalize i
    Next k
End Sub

' "t+1w" = today + 1, moved to a working day; "m-6" = this Monday - 6; "t+1w+1" = the day after that; "end" = the end of this month
Private Function SampleDay(ByVal s As String, ByVal mon As Long) As Long
    Dim n As Long, p As Long
    If s = "end" Then
        SampleDay = AddMonths(MonthStart(TodayNo()), 1) - 1
        Exit Function
    End If
    If Left$(s, 1) = "m" Then n = mon Else n = TodayNo()
    p = InStr(s, "w")
    If p = 0 Then
        SampleDay = n + CLng(Val(Mid$(s, 2)))
    Else
        SampleDay = Workday(n + CLng(Val(Mid$(s, 2, p - 2))), 0) + CLng(Val(Mid$(s, p + 1)))
    End If
End Function

' From now on only real items
Public Sub EndSample()
    If Not gSample Then Exit Sub
    ItN = 0                              ' (the working slots stay as they are)
    gSample = False
    ThisWorkbook.Worksheets("_APP").Range("K1").Value = 1
End Sub
