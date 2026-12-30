Option Explicit
' The sheet for several items at once. What came by mail or messenger is pasted into its first column, a line to a row;
' beside each line stands what it was read as (modLines does the reading). Only the grey cells are for people: the text,
' and what becomes of it. Everything else is written anew after every change.

Private Const TOP1 As Long = 5           ' the first row for lines
Private Const COLS As Long = 9           ' text, what becomes of it, when, title, category, place, note | hidden: the text as it was read, its kind ("-" = left out)
Private Const DEEP As Long = 3000        ' rows that are looked at
Private Const LINE1 As Long = -6         ' working slot
Private Const FREE_AT As String = "G2"   ' the day for lines without one

Private mN As Long                       ' the lines as they were laid out last
Private mText() As String
Private mPick() As String                ' chosen by hand, "" = as proposed
Private mShown() As String               ' what the cells of a row showed
Private mKnown As Boolean
Private mRow() As Long                   ' where the lines stand that are read: those that are not empty, up to the limit and one more
Private mRead As String                  ' what the results in modLines were read from
Private mDay As Long                     ' ... and on which day
Private mWrong As Boolean                ' something was typed over the results
Private mOld As Boolean                  ' there are lines besides those that were just typed or pasted
Private mNext As Long                    ' the day for lines without one when the next lines are the first ones, 0 = as it stands there
Private mNextTodo As Boolean             ' the next lines are to-dos
Private wN As Long                       ' the lines before the last change
Private wText() As String
Private wPick() As String
Private wKnown As Boolean

Private Function Ground() As Worksheet
    Set Ground = SheetAt(SH_MANY)
End Function

' ---- several lines? ---- (then they do not belong into one cell)
Public Function IsMany(ByVal s As String) As Boolean
    Dim v As Variant, k As Long, n As Long
    v = Split(Breaks(s), vbLf)
    For k = 0 To UBound(v)
        If Trim$(v(k)) <> "" Then n = n + 1
    Next k
    IsMany = (n > 1)
End Function

' Every kind of line break -> vbLf
Private Function Breaks(ByVal s As String) As String
    s = Replace(Replace(s, vbCrLf, vbLf), vbCr, vbLf)
    s = Replace(Replace(s, ChrW(11), vbLf), ChrW(12), vbLf)
    Breaks = Replace(Replace(Replace(s, ChrW(133), vbLf), ChrW(8232), vbLf), ChrW(8233), vbLf)
End Function

' ---- what people do on the sheet ----
Public Sub ManyTyped(ByVal Target As Range)
    Dim r1 As Long, r2 As Long, c1 As Long, c2 As Long, k As Long
    r1 = Target.Row
    c1 = Target.Column
    r2 = MinL(r1 + Target.Rows.Count - 1, TOP1 + DEEP - 1)
    c2 = c1 + Target.Columns.Count - 1
    If r2 < TOP1 And r1 = r2 Then        ' above the lines: the day - or something by mistake
        Take 0, 0, 0, 0
        FixDay
        Lay
        mNext = 0
        Exit Sub
    End If
    If Target.Rows.Count > 100000 And mKnown Then
        If Application.CountA(Ground().Columns(1)) > 0 Then      ' whole columns were put in or taken out: the lines are still known
            Lay
            Exit Sub
        End If
    End If
    If Target.Areas.Count > 1 Or Target.Columns.Count > 200 Then r1 = 0      ' (cells here and there, or whole rows: they were cleared, moved or taken out)
    KeepLines
    Take r1, r2, c1, c2
    If mNext > 0 And Not mOld Then SetFree mNext
    FixDay
    Lay
    If mNextTodo Then AsTodo MaxL(r1 - TOP1 + 1, 1)
    mNext = 0
    mNextTodo = False
    k = r1 - TOP1 + 1
    If mWrong Then
        Notice Msg("many.right")
    ElseIf k >= 1 And k <= mN And r1 = r2 And c1 = 2 And c2 = 2 Then
        If mPick(k) <> "" And mShown(k, 2) = "" Then             ' (a line that is only a day, a place ...)
            mPick(k) = ""
            Notice Msg("many.notalone")
        End If
    End If
End Sub

' The sheet came to the front
Public Sub ManyShown()
    mNext = 0
    mNextTodo = False
    Take 0, 0, 0, 0
    If mN = 0 Then SetFree vDay
    Lay
    ManySelect
End Sub

' What comes next was meant for this day (when there are no lines yet), and for the to-dos
Public Sub ManyExpect(ByVal n As Long, ByVal todo As Boolean)
    mNext = n
    mNextTodo = todo
End Sub

' The cursor goes to the first free row
Public Sub ManySelect()
    Dim ws As Worksheet, r As Long
    On Error Resume Next
    Set ws = Ground()
    r = MinL(ws.UsedRange.Row + ws.UsedRange.Rows.Count - 1, TOP1 + DEEP - 1)
    Do While r >= TOP1
        If CellText(ws.Cells(r, 1).Value2) <> "" Then Exit Do
        r = r - 1
    Loop
    ws.Cells(MaxL(r + 1, TOP1), 1).Select
End Sub

' More lines, below those that are there
Public Sub ManyAdd(ByVal s As String, ByVal n As Long, ByVal todo As Boolean)
    Dim k As Long
    KeepLines
    Take 0, 0, 0, 0
    If mN = 0 Then SetFree n
    k = mN
    AddLines s, ""
    Lay
    If todo Then AsTodo k + 1
End Sub

' From this line on: what was read as an event is a to-do
Private Sub AsTodo(ByVal first As Long)
    Dim r As Long
    For r = first To mN
        If mShown(r, 2) = Piece("many.kinds", 0) Then mPick(r) = Piece("many.kinds", 1)
    Next r
    Lay
End Sub

Public Sub ManyClear()
    KeepLines
    mN = 0
    SetFree vDay
    Lay
    ManySelect
End Sub

' Everything that is taken over becomes a to-do; when it is one already, it becomes what it was read as
Public Sub ManyTodo()
    Dim r As Long, v As Variant, all1 As Boolean, s As String
    KeepLines
    Take 0, 0, 0, 0
    If mN = 0 Then Exit Sub
    v = Ground().Range("A" & TOP1 & ":I" & (TOP1 + mN - 1)).Value2
    all1 = AllTodo(v)
    For r = 1 To mN
        s = CellText(v(r, 2))
        If s = Piece("many.kinds", 0) Or s = Piece("many.kinds", 1) Then
            mPick(r) = Piece("many.kinds", 1)
            If all1 Then mPick(r) = Replace(CellText(v(r, 9)), "-", "")
        End If
    Next r
    Lay
End Sub

Private Function AllTodo(ByVal v As Variant) As Boolean
    Dim r As Long, s As String
    For r = 1 To UBound(v, 1)
        s = CellText(v(r, 2))
        If s = Piece("many.kinds", 0) Then
            AllTodo = False
            Exit Function
        End If
        If s = Piece("many.kinds", 1) Then AllTodo = True
    Next r
End Function

Public Function ManyCanUndo() As Boolean
    ManyCanUndo = wKnown
End Function

' Back to the lines before the last change - and with the next Ctrl+Z forth again
Public Sub ManyUndo()
    Dim n As Long, t() As String, p() As String, r As Long
    If Not wKnown Then Exit Sub
    n = wN
    ReDim t(1 To n + 1)
    ReDim p(1 To n + 1)
    For r = 1 To n
        t(r) = wText(r)
        p(r) = wPick(r)
    Next r
    KeepLines
    mN = 0
    For r = 1 To n
        AddLine t(r), p(r)
    Next r
    Lay
End Sub

Private Sub KeepLines()
    Dim r As Long
    wKnown = mKnown
    wN = mN
    ReDim wText(1 To mN + 1)
    ReDim wPick(1 To mN + 1)
    For r = 1 To mN
        wText(r) = mText(r)
        wPick(r) = mPick(r)
    Next r
End Sub

' ---- everything that is chosen becomes an item, in one step ----
Public Sub ManySave()
    Dim r As Long, k As Long, n As Long, first As Long, was As Long
    Take 0, 0, 0, 0
    was = mDay
    Lay
    If was <> 0 And was <> mDay Then     ' it stood here overnight: "tomorrow" is another day now
        Notice Msg("many.newday")
        Exit Sub
    End If
    For k = 1 To LnN
        If LnKind(k) = 1 Then
            If Taken(k, mRow(k)) Then n = n + 1
        End If
    Next k
    If n = 0 Then
        If mN = 0 Then
            Notice Msg("many.empty")
        Else
            Notice Msg("many.none")
        End If
        Exit Sub
    End If
    EndSample
    StartChange
    n = 0
    For k = 1 To LnN
        If LnKind(k) = 1 Then
            If Taken(k, mRow(k)) Then
                r = SaveItem(0, 0, LINE1, 2)
                n = n + 1
                If first = 0 Or It(r).d1 < first Then first = It(r).d1
            End If
        End If
    Next k
    KeepLines
    r = 0
    If LnN = LINES_MAX Then r = mRow(LnN)
    Shorten r
    Lay
    If mN > 0 Then                       ' there are more lines than could be read at once
        gDirty = True
        Notice Msg("many.more", CStr(n))
        Exit Sub
    End If
    GoSheet SH_CAL
    Reveal first
    Changed Msg("many.wrote", CStr(n))
End Sub

' Line k as an item -> slot LINE1. False: it is left out
Private Function Taken(ByVal k As Long, ByVal r As Long) As Boolean
    Dim kind As String
    kind = mPick(r)
    If kind = "" Then
        kind = Piece("many.kinds", 2)
        If LnOn(k) And mShown(r, 7) <> Msg("many.have") Then kind = KindOf(k)
    End If
    ToItem k, kind
    Taken = (kind <> Piece("many.kinds", 2))
End Function

Private Function KindOf(ByVal k As Long) As String
    KindOf = Piece("many.kinds", 0)
    If LnIt(k).todo Then KindOf = Piece("many.kinds", 1)
End Function

Private Sub ToItem(ByVal k As Long, ByVal kind As String)
    CopyRecord LnIt(k), It(LINE1)
    It(LINE1).id = ""
    If kind = Piece("many.kinds", 0) Then It(LINE1).todo = False
    If kind = Piece("many.kinds", 1) Then It(LINE1).todo = True
    If It(LINE1).title = "" Then It(LINE1).title = CatName(CatNo(It(LINE1).cat))
    Normalize LINE1
End Sub

' The first n lines go, the others move up
Private Sub Shorten(ByVal n As Long)
    Dim r As Long, k As Long
    If n > 0 Then
        For r = n + 1 To mN
            If mText(r) <> "" Or k > 0 Then
                k = k + 1
                mText(k) = mText(r)
                mPick(k) = mPick(r)
            End If
        Next r
    End If
    mN = k
End Sub

' ---- from the cells ---- r1 to r2, c1 to c2: what was just typed or pasted (r1 = 0: nothing)
Private Sub Take(ByVal r1 As Long, ByVal r2 As Long, ByVal c1 As Long, ByVal c2 As Long)
    Dim ws As Worksheet, v As Variant, top As Long, last As Long, r As Long, k As Long, s As String, t As String, pick As String, fresh As Boolean
    Set ws = Ground()
    mN = 0
    mWrong = False
    mOld = False
    ReDim mText(1 To 50)
    ReDim mPick(1 To 50)
    If r1 = 0 Then
        r2 = 0
        c1 = 0
        c2 = 0
    End If
    top = TOP1
    If r1 > 0 And r1 < TOP1 Then top = r1                ' (it was pasted over the headings)
    last = MinL(ws.UsedRange.Row + ws.UsedRange.Rows.Count - 1, TOP1 + DEEP - 1)
    If last < top Then Exit Sub
    c2 = MinL(c2, c1 + 59)
    v = ws.Range(ws.Cells(top, 1), ws.Cells(last, MaxL(COLS, c2))).Value2
    For r = top To MinL(last, TOP1 - 1)
        s = ""
        If r <= r2 Then s = RowText(ws, v, r, r - top + 1, c1, c2)
        If s <> "" Then AddLines s, ""
    Next r
    For r = TOP1 To last
        k = r - top + 1
        s = Meant(ws, r, 1, v(k, 1))
        pick = ""
        fresh = (r >= r1 And r <= r2)
        If s <> "" And Not fresh Then mOld = True
        If fresh And c1 = 1 And c2 > 1 Then
            If IsOurs(v, k, c2) Then
                pick = CellText(v(k, 2))
            Else
                s = RowText(ws, v, r, k, c1, c2)   ' a row of a table
            End If
        ElseIf fresh And c1 > 1 Then
            t = RowText(ws, v, r, k, c1, c2)
            If c1 = 2 And c2 = 2 Then
                If s <> "" Then
                    pick = Chosen(t)
                ElseIf PieceNo("many.kinds", t) < 0 Then
                    s = t
                End If
            ElseIf s = "" Then
                s = t                    ' pasted beside the column for it
            Else
                If c1 = 2 Then pick = Chosen(CellText(v(k, 2)))
                If t <> "" And r1 > 0 Then mWrong = True
            End If
        ElseIf s = Plain(v(k, 8)) And CellText(v(k, 9)) <> "" Then
            pick = Chosen(CellText(v(k, 2)))
        End If
        If pick = Proposed(CellText(v(k, 9))) Then pick = ""
        AddLines s, pick
    Next r
    Do While mN > 0
        If mText(mN) <> "" Then Exit Do
        mN = mN - 1
    Loop
End Sub

' What was typed into the second column: an event, a to-do, or not at all
Private Function Chosen(ByVal s As String) As String
    Dim k As Long
    Chosen = Piece("many.kinds", 2)
    For k = 0 To 1
        If s <> "" And Left$(s, 1) = Left$(Piece("many.kinds", k), 1) Then Chosen = Piece("many.kinds", k)
    Next k
End Function

' From the hidden cell: what was proposed for the line
Private Function Proposed(ByVal s As String) As String
    Proposed = s
    If Left$(s, 1) = "-" Then Proposed = Piece("many.kinds", 2)
End Function

Private Sub AddLines(ByVal s As String, ByVal pick As String)
    Dim v As Variant, k As Long
    v = Split(Breaks(s), vbLf)
    If UBound(v) < 1 Then
        AddLine s, pick
        Exit Sub
    End If
    For k = 0 To UBound(v)
        If Trim$(v(k)) <> "" Then AddLine CStr(v(k)), ""
    Next k
End Sub

Private Sub AddLine(ByVal s As String, ByVal pick As String)
    If mN = UBound(mText) Then
        ReDim Preserve mText(1 To mN * 2)
        ReDim Preserve mPick(1 To mN * 2)
    End If
    mN = mN + 1
    mText(mN) = Trim$(Left$(Replace(s, vbTab, " " & RawText("l.bar") & " "), 1000))
    mPick(mN) = pick
End Sub

' Rows of our own that were copied, sorted or filled down are not a table from somewhere else
Private Function IsOurs(ByVal v As Variant, ByVal k As Long, ByVal c2 As Long) As Boolean
    Dim r As Long, c As Long, n As Long
    If Not mKnown Or CellText(v(k, 1)) = "" Then Exit Function
    n = MinL(c2, 7)
    For r = 1 To UBound(mShown, 1)
        For c = 1 To n
            If mShown(r, c) <> Plain(v(k, c)) Then Exit For
        Next c
        If c > n Then
            IsOurs = True
            Exit Function
        End If
    Next r
End Function

' The cells of row r as one text, with bars between them. It is row k of the values v
Private Function RowText(ByVal ws As Worksheet, ByVal v As Variant, ByVal r As Long, ByVal k As Long, ByVal c1 As Long, ByVal c2 As Long) As String
    Dim c As Long, s As String, t As String, full As Long
    For c = c1 To c2
        t = OneLine(Meant(ws, r, c, v(k, c)), 300)
        If c > c1 Then s = s & " " & RawText("l.bar") & " "
        s = s & t
        If t <> "" Then full = Len(s)
    Next c
    RowText = Trim$(Left$(s, full))
End Function

' A cell as it was meant: Excel may have made a date, a time or a formula of the text
Private Function Meant(ByVal ws As Worksheet, ByVal r As Long, ByVal c As Long, ByVal v As Variant) As String
    Dim f As String, d As String, n As Double
    If IsEmpty(v) Or IsNull(v) Then Exit Function
    If VarType(v) = vbString Then
        Meant = Plain(v)
        Exit Function
    End If
    If IsWrong(ws.Cells(r, c), v) Then   ' ("- weekly report" became the formula "=- weekly report")
        If ws.Cells(r, c).HasFormula Then Meant = Mid$(ws.Cells(r, c).Formula, 2)
        Exit Function
    End If
    Meant = CStr(v)
    If VarType(v) = vbBoolean Then Exit Function
    n = CDbl(v)
    f = Letters(ws.Cells(r, c).NumberFormat)
    If n >= 1 And n < 109575 And (InStr(f, "d") > 0 Or InStr(f, "y") > 0) Then
        d = Iso(CLng(Int(n)))
        If InStr(f, "y") = 0 And Left$(d, 4) = Left$(Iso(TodayNo()), 4) Then d = CStr(CLng(Mid$(d, 6, 2))) & "/" & CStr(CLng(Right$(d, 2)))     ' (the year was not written: Excel took this one)
        If InStr(f, "h") > 0 Then d = d & " " & HM(CLng((n - Int(n)) * 1440) Mod 1440)
        Meant = d
    ElseIf n >= 0 And InStr(f, "h") > 0 Then
        Meant = HM(CLng((n - Int(n)) * 1440) Mod 1440)
    End If
End Function

' The letters of a number format, without words in quotes and what stands in brackets
Private Function Letters(ByVal s As String) As String
    Dim k As Long, c As String, shut As String
    s = LCase$(s)
    For k = 1 To Len(s)
        c = Mid$(s, k, 1)
        If shut <> "" Then
            If c = shut Then shut = ""
        ElseIf c = """" Then
            shut = """"
        ElseIf c = "[" Then
            shut = "]"
        Else
            Letters = Letters & c
        End If
    Next k
End Function

' ---- the day for lines without one ----
Private Function FreeDay1() As Long
    FreeDay1 = CellDay(Ground().Range(FREE_AT).Value2)
    If FreeDay1 = 0 Then FreeDay1 = vDay
End Function

Private Sub SetFree(ByVal n As Long)
    Ground().Range(FREE_AT).Value = CDbl(n)
End Sub

Private Sub FixDay()
    Dim n As Long
    n = CellDay(Ground().Range(FREE_AT).Value2)
    If n = 0 Then n = vDay
    SetFree n
End Sub

' ---- onto the sheet ----
Private Sub ReadAll()
    Dim raw() As String, r As Long, n As Long, key As String
    ReDim raw(1 To LINES_MAX + 1)
    ReDim mRow(1 To LINES_MAX + 1)
    key = Iso(TodayNo()) & " " & CStr(FreeDay1()) & " " & CStr(gLoads)
    For r = 1 To mN
        If mText(r) <> "" And n <= LINES_MAX Then
            n = n + 1
            mRow(n) = r
            raw(n) = mText(r)
            key = key & vbLf & raw(n)
        End If
    Next r
    If key <> mRead Then ReadLines raw, n, FreeDay1()
    mRead = key
    mDay = TodayNo()
End Sub

Private Sub Lay()
    Dim ws As Worksheet, a() As Variant, have As Collection, k As Long, r As Long, c As Long, n As Long, kind As String, old1 As Boolean, was As Long, wide As Long
    Set ws = Ground()
    was = MinL(ws.UsedRange.Row + ws.UsedRange.Rows.Count - TOP1, DEEP)
    wide = ws.UsedRange.Column + ws.UsedRange.Columns.Count - 1
    If wide > COLS And was > 0 Then
        CleanArea ws.Range(ws.Cells(TOP1, 1), ws.Cells(TOP1 + was - 1, MinL(wide, 200)))
        ws.Range(ws.Cells(TOP1, COLS + 1), ws.Cells(TOP1 + was - 1, MinL(wide, 200))).Clear
    End If
    ReadAll
    n = MaxL(mN, 4)
    ReDim a(1 To n, 1 To COLS)
    For r = 1 To n
        For c = 1 To COLS
            a(r, c) = ""
        Next c
        If r <= mN Then
            a(r, 1) = Guarded(mText(r))
            a(r, 8) = a(r, 1)
        ElseIf mN = 0 Then
            a(r, 3) = Piece("many.help", r - 1)
        End If
    Next r
    Set have = New Collection
    If Not gSample Then
        For k = 1 To ItN
            Note have, ContentKey(k), k
        Next k
    End If
    For k = 1 To LnN
        r = mRow(k)
        Select Case LnKind(k)
        Case 1
            ToItem k, KindOf(k)
            old1 = (Known(have, ContentKey(LINE1)) > 0)
            kind = KindOf(k)
            a(r, 9) = IIf(LnOn(k) And Not old1, "", "-") & kind
            If mPick(r) <> "" Then
                kind = mPick(r)
            ElseIf Left$(a(r, 9), 1) = "-" Then
                kind = Piece("many.kinds", 2)
            End If
            a(r, 2) = kind
            ToItem k, kind
            a(r, 3) = Described(LINE1)
            If It(LINE1).todo Then a(r, 3) = Msg("ui.by", a(r, 3))
            a(r, 4) = Msg("ui.untitled")
            If LnIt(k).title <> "" Then a(r, 4) = Guarded(It(LINE1).title)
            a(r, 5) = Guarded(CatName(CatNo(It(LINE1).cat)))
            a(r, 6) = Guarded(It(LINE1).place)
            If old1 Then a(r, 7) = Msg("many.have")
        Case 2
            a(r, 3) = MdwText(LnDay(k))
            a(r, 7) = Msg("many.head")
        Case 3
            a(r, 7) = Msg("many.part2")
            If LnIt(LnOf(k)).title <> "" Then a(r, 7) = Msg("many.part", Fit(LnIt(LnOf(k)).title, 60, 9, False))
        End Select
    Next k
    If mRow(LINES_MAX + 1) > 0 Then a(mRow(LINES_MAX + 1), 7) = Msg("many.rest")
    ReDim mShown(1 To n, 1 To 7)
    For r = 1 To n
        For c = 1 To 7
            mShown(r, c) = Plain(a(r, c))
        Next c
    Next r
    Dress ws, MaxL(n, was)
    ws.Range(ws.Cells(TOP1, 1), ws.Cells(TOP1 + n - 1, COLS)).Value = a
    n = 0
    For r = 1 To MaxL(mN, 4)
        If a(r, 2) = "" Or a(r, 2) = Piece("many.kinds", 2) Then
            ws.Range(ws.Cells(TOP1 + r - 1, 1), ws.Cells(TOP1 + r - 1, 7)).Font.Color = IIf(a(r, 2) = "", MUTED, HINT)
        Else
            n = n + 1
        End If
    Next r
    kind = "many.todo"
    If AllTodo(a) Then kind = "many.asread"
    Caption1 ws, "mtodo", Msg(kind)
    If n = 0 Then
        Caption1 ws, "msave", Msg("many.save0")
    Else
        Caption1 ws, "msave", Msg("many.save", CStr(n))
    End If
    mKnown = True
End Sub

Private Sub Caption1(ByVal ws As Worksheet, ByVal name As String, ByVal s As String)
    On Error Resume Next                 ' (somebody may have deleted the button)
    DrawText ws.Shapes.Item(name), s
End Sub

' Pasted cells bring their own looks along: everything back to plain
Private Sub Bare(ByVal r As Range, ByVal size As Double, ByVal ink As Long, ByVal kind As String)
    CleanArea r
    r.ClearContents
    r.NumberFormat = kind
    r.Font.Name = RawText("font")
    r.Font.Size = size
    r.Font.Bold = False
    r.Font.Italic = False
    r.Font.Underline = xlUnderlineStyleNone
    r.Font.Strikethrough = False
    r.Font.Color = ink
    r.HorizontalAlignment = xlLeft
    r.VerticalAlignment = xlCenter
    r.IndentLevel = 1
    r.WrapText = False
    r.ShrinkToFit = False
    r.Interior.Pattern = xlNone
    r.Borders.LineStyle = xlNone
End Sub

Private Sub Ruled(ByVal r As Range, ByVal which As Long, ByVal ink As Long)
    r.Borders(which).LineStyle = xlContinuous
    r.Borders(which).Weight = xlThin
    r.Borders(which).Color = ink
End Sub

' The rows above the lines, after something was pasted or cleared there
Private Sub DressHead(ByVal ws As Worksheet)
    Dim k As Long, n As Long, fine As Boolean, g As Range
    fine = (CellText(ws.Range("A1").Value2) = Msg("many.title") And CellText(ws.Range("A2").Value2) = Msg("many.note") And CellText(ws.Range("F2").Value2) = Msg("many.free"))
    For k = 0 To 6
        If CellText(ws.Cells(TOP1 - 1, k + 1).Value2) <> Piece("many.heads", k) Then fine = False
    Next k
    If fine Then Exit Sub
    n = FreeDay1()
    Bare ws.Range("A1:I4"), 9.5, MUTED, "General"
    ws.Rows(1).RowHeight = 33.75
    ws.Rows(2).RowHeight = 18
    ws.Rows(3).RowHeight = 43.5
    ws.Rows(4).RowHeight = 24
    Set g = ws.Range("A1")
    g.Value = Msg("many.title")
    g.Font.Size = 18
    g.Font.Bold = True
    g.Font.Color = INK1
    ws.Range("A2").Value = Msg("many.note")
    Set g = ws.Range("F2")
    g.Value = Msg("many.free")
    g.IndentLevel = 0
    g.HorizontalAlignment = xlRight
    Set g = ws.Range(FREE_AT)
    g.NumberFormat = "[$-412]yyyy\-mm\-dd\ \(aaa\)"
    g.IndentLevel = 0
    g.HorizontalAlignment = xlCenter
    g.Font.Size = 10
    g.Font.Color = INK1
    g.Interior.Color = RGB(241, 242, 245)
    SetFree n
    Set g = ws.Range("A4:G4")
    g.Font.Size = 10
    g.Font.Bold = True
    g.Font.Color = RGB(58, 58, 60)
    g.Interior.Color = RGB(238, 240, 244)
    For k = 0 To 6
        ws.Cells(TOP1 - 1, k + 1).Value = Piece("many.heads", k)
    Next k
    ws.Range("B4").IndentLevel = 0
    ws.Range("B4").HorizontalAlignment = xlCenter
End Sub

Private Sub Dress(ByVal ws As Worksheet, ByVal n As Long)
    Dim r As Range, g As Range
    DressHead ws
    DropPictures ws, TOP1
    Set r = ws.Range(ws.Cells(TOP1, 1), ws.Cells(TOP1 + n - 1, COLS))
    Bare r, 10, INK1, "@"
    Ruled r, xlEdgeBottom, RGB(230, 230, 234)
    If n > 1 Then Ruled r, xlInsideHorizontal, RGB(230, 230, 234)
    r.RowHeight = 16.5
    Set g = ws.Range(ws.Cells(TOP1 - 1, 1), ws.Cells(TOP1 - 1, COLS))         ' (the first line has just wiped the line above it away)
    Ruled g, xlEdgeBottom, RGB(213, 216, 224)
    Set g = ws.Range(ws.Cells(TOP1, 1), ws.Cells(TOP1 + n - 1, 2))
    g.Interior.Color = RGB(241, 242, 245)
    Set g = ws.Range(ws.Cells(TOP1, 2), ws.Cells(TOP1 + n - 1, 2))
    g.IndentLevel = 0
    g.HorizontalAlignment = xlCenter
    g.Validation.Add xlValidateList, xlValidAlertWarning, xlBetween, Replace(RawText("many.kinds"), "|", ",")
    g.Validation.ShowError = False
    Set g = ws.Range(ws.Cells(TOP1, 4), ws.Cells(TOP1 + n - 1, 4))
    g.Font.Bold = (mN > 0)
End Sub
