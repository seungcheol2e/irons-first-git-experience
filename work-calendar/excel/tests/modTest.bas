Option Explicit
' Only in test builds: lets the test script run the logic and read the answers as text.

Private gLook(1 To 200) As String        ' see Looks

Public Sub TestSetup(ByVal nowIs As Double)
    Dim c As Long, v As Variant, ws As Worksheet
    gNow = nowIs
    Set ws = ThisWorkbook.Worksheets(3)
    CatN = 0
    For c = 1 To 6
        CatN = c
        CatId(c) = ws.Cells(5 + c, 8).Value
        CatName(c) = ws.Cells(5 + c, 5).Value
    Next c
    v = ws.Range("I6:J400").Value
    LoadHolidays v
    ClearItems
End Sub

Private Function ItemText(ByVal i As Long) As String
    Dim a As String
    a = "event"
    If It(i).todo Then a = "todo"
    a = a & "|" & It(i).title & "|" & It(i).cat & "|" & IIf(It(i).allDay, "Y", "") & "|" & Iso(It(i).d1) & "|" & HM(It(i).t1) & "|" & Iso(It(i).d2) & "|" & HM(It(i).t2)
    a = a & "|" & It(i).rep & "|" & It(i).days & "|" & Iso(It(i).till) & "|" & IsoList(It(i).skip) & "|" & IsoList(It(i).done) & "|" & It(i).place & "|" & Replace(It(i).memo, vbLf, "\n")
    ItemText = a
End Function

Private Function IsoList(ByVal s As String) As String
    Dim v As Variant
    If s = "" Then Exit Function
    For Each v In Split(Trim$(s), " ")
        IsoList = IsoList & IIf(IsoList = "", "", " ") & Iso(CLng(v))
    Next v
End Function

' Each line read as a sentence
Public Function TestRead(ByVal nowIs As Double, ByVal lines As String) As String
    On Error GoTo bad
    Dim v As Variant, k As Long, out As String
    TestSetup nowIs
    v = Split(lines, vbLf)
    For k = 0 To UBound(v)
        ReadLine v(k), TodayNo(), 540, 1080
        out = out & ItemText(READ1) & "|" & IIf(PHasDate, 1, 0) & IIf(PHasTime, 1, 0) & IIf(PHasRepeat, 1, 0) & IIf(PHasPlace, 1, 0) & IIf(PFound, 1, 0) & vbLf
    Next k
    TestRead = out
    Exit Function
bad:
    TestRead = "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

' Several lines at once: for each one what it is, see expect.mjs
Public Function TestLines(ByVal nowIs As Double, ByVal onDay As String, ByVal lines As String) As String
    On Error GoTo bad
    Dim v As Variant, raw() As String, k As Long, out As String, s As String
    TestSetup nowIs
    gWork1 = 540
    gWork2 = 1080
    v = Split(lines, vbLf)
    ReDim raw(1 To UBound(v) + 2)
    For k = 0 To UBound(v)
        raw(k + 1) = v(k)
    Next k
    ReadLines raw, UBound(v) + 1, IsoNo(onDay)
    For k = 1 To LnN
        s = CStr(LnKind(k))
        If LnKind(k) = 1 Then
            s = s & IIf(LnOn(k), " +", " -") & IIf(LnIt(k).title = "", "? ", " ")
            CopyRecord LnIt(k), It(FORM)
            If It(FORM).title = "" Then It(FORM).title = CatName(CatNo(It(FORM).cat))
            Normalize FORM
            s = s & ItemText(FORM)
        ElseIf LnKind(k) = 2 Then
            s = s & " " & Iso(LnDay(k))
        ElseIf LnKind(k) = 3 Then
            s = s & " " & LnOf(k)
        End If
        If k > 1 Then out = out & vbLf
        out = out & s
    Next k
    TestLines = out
    Exit Function
bad:
    TestLines = "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

Private Function NumList(ByVal s As String) As String
    Dim v As Variant, k As Long
    If s = "" Then Exit Function
    v = Split(s, " ")
    For k = 0 To UBound(v)
        NumList = NumList & " " & IsoNo(v(k))
    Next k
End Function

' One line of text, the same fields as ItemText -> a slot
Private Sub LoadLine(ByVal s As String, ByVal i As Long)
    Dim f As Variant
    f = Split(s, "|")
    Blank i
    It(i).todo = (f(0) = "todo")
    It(i).title = f(1)
    It(i).cat = f(2)
    It(i).allDay = (f(3) = "Y")
    It(i).d1 = IsoNo(f(4))
    It(i).t1 = MinOf(f(5))
    It(i).d2 = IsoNo(f(6))
    It(i).t2 = MinOf(f(7))
    It(i).rep = CLng(Val(f(8)))
    It(i).days = CLng(Val(f(9)))
    It(i).till = IsoNo(f(10))
    It(i).skip = NumList(f(11))
    It(i).done = NumList(f(12))
    It(i).place = f(13)
    It(i).memo = Replace(f(14), "\n", vbLf)
    Normalize i
End Sub

Private Sub LoadLines(ByVal lines As String)
    Dim v As Variant, k As Long, i As Long
    ClearItems
    v = Split(lines, vbLf)
    For k = 0 To UBound(v)
        If v(k) <> "" Then
            i = NewSlot()
            LoadLine v(k), i
            It(i).id = "i" & (k + 1)
            It(i).row = k + 1
        End If
    Next k
End Sub

Public Function TestItems(ByVal nowIs As Double, ByVal lines As String) As String
    On Error GoTo bad
    Dim i As Long
    TestSetup nowIs
    LoadLines lines
    For i = 1 To ItN
        TestItems = TestItems & ItemText(i) & "|" & RepeatText(i) & vbLf
    Next i
    Exit Function
bad:
    TestItems = "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

' Everything the screens work out for a stretch of days
Public Function TestDays(ByVal nowIs As Double, ByVal lines As String, ByVal fromDay As String, ByVal toDay As String) As String
    On Error GoTo bad
    Dim k As Long, n As Long, out As String, lo As Long, hi As Long
    TestSetup nowIs
    LoadLines lines
    lo = IsoNo(fromDay)
    hi = IsoNo(toDay)
    Unfold lo, hi, 0
    For k = 1 To OcN
        out = out & "o " & It(Oc(k).i).id & " " & Iso(Oc(k).s) & " " & Iso(Oc(k).e) & " " & Oc(k).sm & " " & Oc(k).em & " " & IIf(Oc(k).bar, "b", "-") & IIf(Oc(k).done, "d", "-") & vbLf
    Next k
    For n = lo To hi Step 7
        LanesFor n, 7, 0
        For k = 1 To LaN
            out = out & "l " & It(Oc(La(k).o).i).id & " " & La(k).a & " " & La(k).b & " " & La(k).lane & " " & IIf(La(k).head, "h", "-") & IIf(La(k).tail, "t", "-") & vbLf
        Next k
    Next n
    For n = lo To hi
        out = out & "m " & Iso(n) & " " & Booked(n) & vbLf
        For k = 1 To SegN
            out = out & "c " & It(Oc(Seg(k).o).i).id & " " & Seg(k).a & " " & Seg(k).b & " " & Seg(k).col & " " & Seg(k).cols & " " & Seg(k).wide & vbLf
        Next k
    Next n
    TestDays = out
    Exit Function
bad:
    TestDays = "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

Public Function TestDates(ByVal nowIs As Double) As String
    On Error GoTo bad
    Dim n As Long
    TestSetup nowIs
    For n = DateSerial(2024, 12, 20) To DateSerial(2032, 1, 10)
        TestDates = TestDates & n & " " & DowOf(n) & " " & WeekNo(n) & " " & Iso(AddMonths(n, 1)) & " " & Iso(AddMonths(n, -13)) & " " & HolidayOf(n) & vbLf
        If n Mod 3 = 0 Then n = n + 2
    Next n
    Exit Function
bad:
    TestDates = "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

' Where 80 days around today are put off to
Public Function TestLater(ByVal nowIs As Double) As String
    On Error GoTo bad
    Dim n As Long
    TestSetup nowIs
    For n = TodayNo() - 20 To TodayNo() + 59
        TestLater = TestLater & Iso(n) & " " & Iso(LaterDay(n, 1)) & " " & LaterText(n, 1) & " " & Iso(LaterDay(n, 2)) & " " & LaterText(n, 2) & vbLf
    Next n
    Exit Function
bad:
    TestLater = "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

' Each line: kind <tab> scope <tab> day <tab> item <tab> the item after the change. Undone again afterwards
Public Function TestEdits(ByVal nowIs As Double, ByVal lines As String) As String
    Dim v As Variant, f As Variant, k As Long, i As Long, out As String, was As String, r As String
    On Error GoTo bad
    TestSetup nowIs
    v = Split(lines, vbLf)
    For k = 0 To UBound(v)
        f = Split(v(k), vbTab)
        LoadLines f(3) & vbLf & f(4)
        gSample = True
        CopyItem 2, FORM
        ItN = 1
        was = ItemText(1)
        StartChange
        If f(0) = "save" Then
            SaveItem 1, IsoNo(f(2)), FORM, CLng(f(1))
        ElseIf f(0) = "drop" Then
            RemoveItem 1, IsoNo(f(2)), CLng(f(1))
        Else
            ToggleDone 1, IsoNo(f(2))
        End If
        r = ""
        For i = 1 To ItN
            r = r & vbTab & ItemText(i)
        Next i
        UndoChange
        If ItN <> 1 Then
            r = r & " UNDO LEFT " & ItN
        ElseIf ItemText(1) <> was Then
            r = r & " UNDO " & ItemText(1)
        End If
        out = out & r & vbLf
    Next k
    TestEdits = out
    Exit Function
bad:
    TestEdits = "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

' Items -> data sheet -> read back
Public Function TestSheet(ByVal nowIs As Double, ByVal lines As String) As String
    Dim v As Variant, k As Long, i As Long, out As String
    On Error GoTo bad
    gNow = nowIs
    ThisWorkbook.Worksheets("_APP").Range("K1").Value = 1
    LoadAll
    out = "start " & ItN & vbLf
    v = Split(lines, vbLf)
    StartChange
    For k = 0 To UBound(v)
        LoadLine v(k), FORM
        i = SaveItem(0, 0, FORM, 2)
        It(i).skip = It(FORM).skip
        It(i).done = It(FORM).done
        StoreItem i
    Next k
    LoadAll
    For i = 1 To ItN
        out = out & ItemText(i) & vbLf
    Next i
    TestSheet = out & "end " & ItN & " bad " & gBad & vbLf
    Exit Function
bad:
    TestSheet = "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

Public Function TestImport(ByVal nowIs As Double, ByVal path As String, ByVal again As Long) As String
    Dim i As Long, out As String, k As Long
    On Error GoTo bad
    gNow = nowIs
    ThisWorkbook.Worksheets("_APP").Range("K1").Value = 1
    LoadAll
    For k = 0 To again
        out = out & ImportText(ReadFile(path)) & " " & InNew & " " & InChanged & " " & InSame & " " & InBad & vbLf
    Next k
    LoadAll
    For i = 1 To ItN
        out = out & ItemText(i) & vbLf
    Next i
    TestImport = out
    Exit Function
bad:
    TestImport = "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

' Import, export to another file, undo
Public Function TestExport(ByVal nowIs As Double, ByVal path As String, ByVal other As String) As String
    On Error GoTo bad
    gNow = nowIs
    ThisWorkbook.Worksheets("_APP").Range("K1").Value = 1
    LoadAll
    ImportText ReadFile(path)
    LoadAll
    WriteFile other, FileText()
    TestExport = "ok " & ItN
    Exit Function
bad:
    TestExport = "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

Public Function TestSample(ByVal nowIs As Double) As String
    Dim i As Long
    On Error GoTo bad
    gNow = nowIs
    LoadAll
    For i = 1 To ItN
        TestSample = TestSample & ItemText(i) & vbLf
    Next i
    Exit Function
bad:
    TestSample = "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

' Plays one step after another, as a person would do them, and tells what is on the screen after each "see".
'   tap <shape>   tapon <text>: the shape that shows it   on <day> <text>   quick <text>   find <text>   form <key> <text>   key <macro>   now <number>
'   cell <sheet>|<row>|<column>|<text>   to <sheet>   files <path>   room <width>   lost: a macro was stopped   see <group>
' Every step begins with a line "@ number" in the answer.
Public Function TestPlay(ByVal nowIs As Double, ByVal steps As String) As String
    Dim v As Variant, k As Long, p As Long, s As String, rest As String, out As String, f As Variant, i As Long
    On Error GoTo bad
    gNow = nowIs
    gTrouble = ""
    gReady = False
    gSaves = 0
    OpenApp
    v = Split(steps, vbLf)
    For k = 0 To UBound(v)
        p = InStr(v(k) & " ", " ")
        s = Left$(v(k), p - 1)
        rest = Mid$(v(k), p + 1)
        out = out & "@ " & k & vbLf
        Select Case s
        Case "tap"
            i = NumberOf(rest)
            If InStr("|dback|dout|dinto|sback|sout|sinto|msave|mback|mtodo|mclear|", "|" & rest & "|") > 0 Then      ' (on the other sheets)
                TapOn rest
            ElseIf i = 0 Then
                out = out & "NO SHAPE " & rest & vbLf
            ElseIf Not IsShown(i) Then
                out = out & "HIDDEN " & rest & vbLf
            Else
                TapOn rest
            End If
        Case "tapon"
            For i = ShN To 1 Step -1
                If Said(i) = rest Then Exit For
            Next i
            If i = 0 Then
                out = out & "NO TEXT " & rest & vbLf
            Else
                TapOn ShName(i)
            End If
        Case "on"                        ' <day> <text>: the shape that shows this text and stands for that day
            For i = ShN To 1 Step -1
                If Said(i) = Mid$(rest, 12) And HitD(i) = IsoNo(Left$(rest, 10)) Then Exit For
            Next i
            If i = 0 Then
                out = out & "NO TEXT " & rest & vbLf
            Else
                TapOn ShName(i)
            End If
        Case "quick"
            Cel("quick").Value = Unfolded(rest)
            Typed Cel("quick")
        Case "find"
            Cel("find").Value = rest
            Typed Cel("find")
        Case "form"
            p = InStr(rest & " ", " ")
            s = Left$(rest, p - 1)
            If Cel(s).Cells(1, 1).Locked Then out = out & "LOCKED " & s & vbLf
            If s = "title" Or s = "place" Or s = "memo" Then
                Cel(s).Cells(1, 1).Value = Unfolded(Mid$(rest, p + 1))
            Else
                Cel(s).Cells(1, 1).Value = AsTyped(Mid$(rest, p + 1))
            End If
            Typed Cel(s)
        Case "key"
            If rest = "KeyEsc" Then KeyEsc
            If rest = "KeyNew" Then KeyNew
            If rest = "KeyNext" Then KeyNext
            If rest = "KeyPrev" Then KeyPrev
            If rest = "KeySave" Then KeySave
            If rest = "KeyPaste" Then KeyPaste
            If rest = "UndoLast" Then UndoLast
            If rest = "undo" Then
                If gUndo = "UndoMany" Then UndoMany
                If gUndo = "UndoLast" Then UndoLast
            End If
        Case "clip"                      ' <cell> <text>: copied somewhere else; that cell of the calendar is selected
            p = InStr(rest & " ", " ")
            gCursor = Left$(rest, p - 1)
            gClip = Unfolded(Mid$(rest, p + 1))
        Case "paste", "pasted"           ' <row>,<column> <text>: into the sheet for several items; pasted: as Excel changes it
            p = InStr(rest & " ", " ")
            f = Split(Left$(rest, p - 1), ",")
            PutLines CLng(f(0)), CLng(f(1)), Unfolded(Mid$(rest, p + 1)), (s = "pasted")
        Case "plenty"                    ' <number> <text>: so many lines, "1 text", "2 text" ...
            p = InStr(rest & " ", " ")
            s = ""
            For i = 1 To CLng(Left$(rest, p - 1))
                If i > 1 Then s = s & vbLf
                s = s & Mid$(rest, p + 1) & " " & i
            Next i
            PutLines 5, 1, s, False
        Case "wipe"                      ' <cells>: Delete was pressed there
            SheetAt(SH_MANY).Range(rest).ClearContents
            ManyChanged SheetAt(SH_MANY).Range(rest)
        Case "many"
            out = out & "--- many" & vbLf & ManySeen()
        Case "folder"                    ' <folder>: the file is there (the folder is made)
            If Dir$(rest, 16) = "" Then MkDir rest
            gFolder = rest & "/"
        Case "book"
            gBook = rest
        Case "away"                      ' the file is somewhere on the web
            gFolder = rest & "/"
        Case "line"
            out = out & CellText(SheetAt(SH_SET).Range("B13").Value2) & vbLf
        Case "nocopy"
            gNoCopy = (rest = "1")
        Case "put"                       ' <file> <text>: into the folder with the copies
            p = InStr(rest, "|")
            WriteFile CopyFolder() & Left$(rest, p - 1), Mid$(rest, p + 1)
        Case "copies"
            out = out & "--- copies" & vbLf & CopiesSeen()
        Case "looks"                     ' the first time: remember how that sheet looks; after that: what has changed
            out = out & "--- looks" & vbLf & Looks()
        Case "now"
            gNow = CDbl(rest)
        Case "cell"
            f = Split(rest, "|")
            ThisWorkbook.Worksheets(CLng(f(0))).Cells(CLng(f(1)), CLng(f(2))).Value = AsTyped(CStr(f(3)))
            If f(0) = "4" Then
                ManyChanged SheetAt(SH_MANY).Cells(CLng(f(1)), CLng(f(2)))
            Else
                OtherSheetTyped
            End If
        Case "to"
            ThisWorkbook.Worksheets(CLng(rest)).Activate
            If rest = "1" Or rest = "4" Then SheetShown
        Case "unsaved"                   ' would Excel ask before closing the file?
            out = out & IIf(ThisWorkbook.Saved, "nothing", "something") & vbLf
        Case "saves"
            out = out & "--- saves " & gSaves & vbLf
        Case "lock"
            gLocked = (rest = "1")
        Case "room"
            gRoom = rest
            FitAgain
        Case "lost"
            gReady = False
        Case "drop"
            ThisWorkbook.Worksheets(2).Rows(CLng(rest)).Delete
            OtherSheetTyped
        Case "file"
            out = out & ReadFile(gFiles) & vbLf
        Case "row"
            For i = 1 To 17
                out = out & CellText(ThisWorkbook.Worksheets(2).Cells(CLng(rest), i).Value2) & "|"
            Next i
            out = out & vbLf
        Case "files"
            gFiles = rest
        Case "save"
            BeforeSaving
            out = out & "--- saving" & vbLf & Seen("cover")
            AfterSaving True
        Case "see"
            out = out & "--- " & rest & vbLf & Seen(rest)
        Case "items"
            out = out & "--- items " & ItN & " sample " & gSample & " bad " & gBad & vbLf
            For i = 1 To ItN
                out = out & ItemText(i) & vbLf
            Next i
        End Select
        If gTrouble <> "" Then
            out = out & "TROUBLE at " & v(k) & ": " & gTrouble & vbLf
            gTrouble = ""
        End If
    Next k
    gReady = False                       ' (so that storing a picture of the screen does not bring the cover)
    TestPlay = out
    Exit Function
bad:
    TestPlay = out & "ERR " & Err.Number & " " & Err.Description & " line " & Erl & vbLf
End Function

' The shapes whose fill (1), line (2), corners (4) or text (8) were changed: they must have one in the design
Public Function TestMarks() As String
    Dim k As Long
    For k = 1 To ShN
        If gMark(k) > 0 Then TestMarks = TestMarks & ShName(k) & " " & gMark(k) & vbLf
    Next k
End Function

' The words of a group of shapes ("head" = those without a group)
Private Function Seen(ByVal group As String) As String
    Dim k As Long, g As String
    For k = 1 To ShN
        g = ShGroup(k)
        If g = "" Then g = "head"
        If g = group And Said(k) <> "" Then Seen = Seen & ShName(k) & "|" & Replace(Said(k), vbCr, "/") & vbLf
    Next k
    If group = "form" And vForm = 1 Then Seen = Seen & "cells|" & Shown("title") & "|" & Shown("d1") & " " & Shown("t1") & "|" & Shown("d2") & " " & Shown("t2") & "|" & Shown("until") & "|" & Shown("place") & "|" & Shown("memo") & vbLf
    If group = "cover" Then
        g = "hidden"
        For k = 1 To ShN
            If ShGroup(k) = "cover" And IsShown(k) Then g = "shown"
        Next k
        Seen = "cover " & g & vbLf
    End If
End Function

' What stands in a cell of the form
Private Function Shown(ByVal key As String) As String
    Dim v As Variant
    v = Cel(key).Cells(1, 1).Value
    If CellText(v) = "" Then Exit Function
    Shown = CellText(v)
    If key = "d1" Or key = "d2" Or key = "until" Then Shown = Iso(CellDay(v))
    If key = "t1" Or key = "t2" Then Shown = HM(CellMin(v))
End Function

' In the steps a line break is written as Chr(30), a tab as Chr(29)
Private Function Unfolded(ByVal s As String) As String
    Unfolded = Replace(Replace(s, Chr(30), vbLf), Chr(29), vbTab)
End Function

' Puts lines (with tabs: cells) onto the sheet for several items, as pasting does
Public Sub PutLines(ByVal r As Long, ByVal c As Long, ByVal s As String, ByVal changed1 As Boolean)
    Dim v As Variant, f As Variant, k As Long, i As Long, wide As Long, ws As Worksheet, one As Range
    Set ws = SheetAt(SH_MANY)
    v = Split(s, vbLf)
    For k = 0 To UBound(v)
        wide = MaxL(wide, UBound(Split(v(k), vbTab)))
    Next k
    For k = 0 To UBound(v)
        f = Split(v(k), vbTab)
        For i = 0 To wide
            Set one = ws.Cells(r + k, c + i)
            one.ClearContents
            If i <= UBound(f) Then
                If changed1 Then
                    AsExcel one, CStr(f(i))
                Else
                    one.NumberFormat = "@"
                    one.Value = f(i)
                End If
            End If
        Next i
    Next k
    ManyChanged ws.Range(ws.Cells(r, c), ws.Cells(r + UBound(v), c + wide))
End Sub

' "1/5" becomes a date of this year, "10:00" a time, "- word" a formula, and a mail brings its own looks along
Private Sub AsExcel(ByVal one As Range, ByVal s As String)
    Dim f As Variant, q As String
    q = Chr(34)
    one.NumberFormat = "General"
    one.Font.Size = 14
    one.Font.Color = RGB(255, 0, 0)
    one.Interior.Color = RGB(255, 255, 0)
    one.WrapText = True
    If s Like "#/#" Or s Like "##/##" Or s Like "#/##" Then
        f = Split(s, "/")
        one.Value = CDbl(DayNo(CLng(Left$(Iso(TodayNo()), 4)), CLng(f(0)), CLng(f(1))))
        one.NumberFormat = "mm" & q & Mid$(RawText("u.md"), 4, 1) & q & " dd" & q & Right$(RawText("u.md"), 1) & q
    ElseIf s Like "####-##-##" Then
        one.Value = CDbl(IsoNo(s))
        one.NumberFormat = "yyyy-mm-dd"
    ElseIf s Like "##:##" Then
        one.Value = MinOf(s) / 1440#
        one.NumberFormat = "[$-412]h:mm;@"
    ElseIf Left$(s, 1) = "-" Then
        one.Formula = "=" & s
    Else
        one.Value = s
    End If
End Sub

Private Function CopyFolder() As String
    Dim s As String
    s = BookFile()
    CopyFolder = BookFolder() & Msg("copy.folder", Left$(s, Len(s) - 5)) & "/"
End Function

' The files in the folder with the copies, by name, with what stands in them; and the line on the settings sheet
Private Function CopiesSeen() As String
    Dim f As String, names As String, v As Variant, i As Long, k As Long
    If Dir$(BookFolder() & "*", 16) <> "" Then f = Dir$(CopyFolder() & "*")
    Do While f <> ""
        names = names & "|" & f
        f = Dir$()
    Loop
    v = Split(Mid$(names, 2), "|")
    For i = 0 To UBound(v) - 1
        For k = i + 1 To UBound(v)
            If v(k) < v(i) Then
                f = v(i)
                v(i) = v(k)
                v(k) = f
            End If
        Next k
    Next i
    For i = 0 To UBound(v)
        CopiesSeen = CopiesSeen & v(i) & " = " & Trim$(ReadFile(CopyFolder() & v(i))) & vbLf
    Next i
    CopiesSeen = CopiesSeen & "line|" & CellText(SheetAt(SH_SET).Range("B13").Value2) & vbLf
End Function

' How the cells of that sheet look (the text colour of the lines says what becomes of them: not here)
Private Function Looks() As String
    Dim ws As Worksheet, r As Long, c As Long, k As Long, s As String, all1 As String, one As Range
    Set ws = SheetAt(SH_MANY)
    If CellText(ws.Range("G2").Value2) = "" Then ws.Range("G2").Value = CDbl(TodayNo())
    For r = 1 To 12
        For c = 1 To 9
            Set one = ws.Cells(r, c)
            s = ""
            If r > 4 Or Plain(one.Value2) <> "" Then
                s = CStr(one.Font.Name) & " " & CStr(one.Font.Size) & " " & CStr(one.Font.Italic) & " " & CStr(one.HorizontalAlignment) & " " & CStr(one.VerticalAlignment)
                s = s & " " & CStr(one.IndentLevel) & " " & CStr(one.NumberFormat) & " " & CStr(one.WrapText)
                If r < 5 Then s = s & " " & CStr(one.Font.Bold) & " " & CStr(one.Font.Color) & " " & Plain(one.Value2)
            End If
            s = s & " " & CStr(one.Interior.Color) & " " & CStr(one.RowHeight)
            k = k + 1
            If gLook(k) = "" Then
                gLook(k) = s
            ElseIf gLook(k) <> s Then
                all1 = all1 & r & "," & c & " was " & gLook(k) & " is " & s & vbLf
            End If
        Next c
    Next r
    If all1 = "" Then all1 = "same" & vbLf
    Looks = all1
End Function

' The sheet for several items as it can be read
Private Function ManySeen() As String
    Dim ws As Worksheet, r As Long, c As Long, last As Long, s As String
    Set ws = SheetAt(SH_MANY)
    ManySeen = "buttons|" & UnoText(ws.Shapes("msave")) & "|" & UnoText(ws.Shapes("mtodo")) & "|" & Iso(CellDay(ws.Range("G2").Value2)) & vbLf
    last = ws.UsedRange.Row + ws.UsedRange.Rows.Count - 1
    For r = 5 To last
        s = ""
        For c = 1 To 7
            s = s & "|" & Plain(ws.Cells(r, c).Value2)
        Next c
        If Len(s) > 7 Then ManySeen = ManySeen & r & s & vbLf
    Next r
End Function

' What Excel makes of a date or a time that is typed into a cell
Private Function AsTyped(ByVal s As String) As Variant
    AsTyped = s
    If IsDigits(s) Then AsTyped = CDbl(s)
    If s Like "####-##-##" Then AsTyped = DayNo(CLng(Left$(s, 4)), CLng(Mid$(s, 6, 2)), CLng(Right$(s, 2)))
    If s Like "##:##" Then
        If CLng(Left$(s, 2)) < 24 And CLng(Right$(s, 2)) < 60 Then AsTyped = (CLng(Left$(s, 2)) * 60 + CLng(Right$(s, 2))) / 1440#
    End If
End Function
