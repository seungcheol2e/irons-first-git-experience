Option Explicit
' Everything begins here: a click on a shape (Tap), a cell that was typed in, a key, opening, saving and closing.
' Each of them goes through Enter and Leave, which open and lock the sheet and give Excel its normal state back whatever happens.

Public gReady As Boolean
Public gDirty As Boolean                 ' something was changed that has to be saved
Public gTrouble As String                ' tests: the last error

Private mBusy As Boolean
Private mSaved As Boolean                ' nothing was left to be stored before this action,
Private mKept As Boolean                 ' ... and after the last one (what is typed into a cell has already changed that)
Private mPainted As Double                ' when everything was drawn last (seconds of the day)
Private mRoom As String                  ' the room in the window when the calendar was fitted to it, see RoomNow
Private mDue As Boolean                  ' everything has to be drawn again before this is over
Private mLook() As Variant               ' how the cells to type in look, see LearnLooks
Private mAct As Long                     ' what the button of the message does: 1 undo, 2 open the form again
Private mSay As String                   ' a message that waits until no other one is shown

Public Function CalSheet() As Worksheet
    Set CalSheet = SheetAt(SH_CAL)
End Function

Private Function InFront(ByVal n As Long) As Boolean
    If ActiveWorkbook Is Nothing Then Exit Function
    If ActiveWorkbook.Name = ThisWorkbook.Name Then InFront = (ActiveSheet.Name = SheetAt(n).Name)
End Function

Private Function OnCalendar() As Boolean
    OnCalendar = InFront(SH_CAL)
End Function

' ---- before and after ----
Private Function Enter() As Boolean
    If mBusy Then Exit Function
    mBusy = True
    Application.EnableCancelKey = 0      ' (Esc closes the form; pressed twice it would stop the macro. Excel takes this back by itself)
    mSaved = ThisWorkbook.Saved
    gDirty = False
    Application.ScreenUpdating = False
    Application.EnableEvents = False
    CalSheet().Unprotect
    If Not gReady Then Boot
    NewDay
    KeepCopy
    If OnCalendar() And (mDue Or RoomNow() <> mRoom) Then FitScreen
    Enter = True
End Function

Private Sub Finish()
    If mDue And OnCalendar() Then PaintAll
    Leave
End Sub

Private Sub Leave()
    On Error Resume Next
    If gSample Then gDirty = False
    If gDirty And gAuto Then SaveNow
    If mSay <> "" And OnCalendar() And Not IsShown(Ix("tbox")) Then
        Toast mSay, 0
        mSay = ""
    End If
    Locked
    Application.EnableEvents = True
    Application.ScreenUpdating = True
    If mSaved And Not gDirty Then ThisWorkbook.Saved = True      ' looking around is not a change
    mKept = ThisWorkbook.Saved
    If InFront(SH_MANY) Then             ' Ctrl+Z
        If ManyCanUndo() Then OfferUndo Msg("many.undo"), "UndoMany"
    ElseIf CanUndo() Then
        OfferUndo Msg("ui.undo"), "UndoLast"
    End If
    mBusy = False
End Sub

Private Sub Locked()
    CalSheet().Protect DrawingObjects:=True, Contents:=True, Scenarios:=True
    LockScreen CalSheet(), "A1:K27"
End Sub

Private Sub Failed(ByVal n As Long, ByVal text As String)
    gTrouble = n & " " & text
    If gNow > 0 Then Exit Sub            ' tests read gTrouble
    Application.ScreenUpdating = True
    MsgBox Msg("ui.failed", CStr(n), text), 48, Msg("ui.name")
End Sub

Private Sub Boot()
    Dim v As Variant
    ShapesLoad
    LoadAll
    StartChange
    vToday = TodayNo()
    vDay = vToday
    vMonth = MonthStart(vToday)
    v = ThisWorkbook.Worksheets("_APP").Range("K2:K3").Value2
    vTab = 1
    If v(1, 1) = 2 Or v(1, 1) = 3 Then vTab = v(1, 1)
    vSpan = 7
    If v(2, 1) = 1 Or v(2, 1) = 5 Then vSpan = v(2, 1)
    HideGroup "toast"
    HideGroup "cover"
    LearnLooks
    FitRows
    vForm = 1                            ' (it may still stand there from before)
    FormClose
    PaintAccent
    mDue = True
    gReady = True
End Sub

' The date has changed since the last click
Private Sub NewDay()
    If TodayNo() = vToday Then Exit Sub
    If vDay = vToday Then
        vDay = TodayNo()
        vMonth = MonthStart(vDay)
    End If
    vToday = TodayNo()
End Sub

Public Sub PaintAll()
    PaintPane
    If vForm = 0 Then PaintSide
    ShowHints
    mDue = False
    mPainted = Timer
End Sub

' The grey words in the empty cells above the calendar
Private Sub ShowHints()
    If CellText(Cel("quick").Value2) = "" Then
        PlaceAt Ix("qph"), ShY(Ix("qph"))
    Else
        Hide Ix("qph")
    End If
    If CellText(Cel("find").Value2) = "" Then
        PlaceAt Ix("fph"), ShY(Ix("fph"))
        Hide Ix("fx")
        Hide Ix("fxi")
    Else
        Hide Ix("fph")
        PlaceAt Ix("fx"), ShY(Ix("fx"))
        PlaceAt Ix("fxi"), ShY(Ix("fxi"))
    End If
End Sub

' ---- opening ----
Public Sub OpenApp()
    On Error GoTo bad
    CalSheet().Activate
    gReady = False
    If Not Enter() Then Exit Sub
    PickCell "quick"
    Keys SH_CAL
    Finish
    Exit Sub
bad:
    Failed Err.Number, Err.Description
    Leave
End Sub

' After the window has another size
Public Sub FitAgain()
    On Error GoTo bad
    If Not OnCalendar() Then Exit Sub
    If RoomNow() = mRoom Then Exit Sub
    If Not Enter() Then Exit Sub
    Finish
    Exit Sub
bad:
    Failed Err.Number, Err.Description
    Leave
End Sub

' Rows come out a little higher or lower on some screens: the shapes of the form follow the cells they stand on
Private Sub FitRows()
    Dim v As Variant, r As Long, k As Long, y As Double, ws As Worksheet, top1() As Double, by1() As Double, n As Long
    Set ws = CalSheet()
    v = Split(RawText("fit.rows"), "|")
    n = UBound(v) + 1
    ReDim top1(1 To n)
    ReDim by1(1 To n)
    For r = 1 To n
        top1(r) = y
        by1(r) = ws.Cells(r, 1).Top / PT - y
        y = y + Val(v(r - 1))
    Next r
    For k = 1 To ShN
        If ShGroup(k) = "form" Then
            r = n
            Do While r > 1 And ShY(k) + ShH(k) / 2 < top1(r)
                r = r - 1
            Loop
            ShY(k) = ShY(k) + by1(r)
        End If
    Next k
End Sub

Private Sub FitScreen()
    Dim v As Variant, c As Long, ws As Worksheet, wide As Double
    Set ws = CalSheet()
    v = Split(RawText("fit.cols"), "|")
    For c = 1 To UBound(v) + 1
        If c <> 2 Then SetWidth ws.Columns(c), Val(v(c - 1))
    Next c
    wide = RoomFor(ws, 27)
    SetWidth ws.Columns(2), wide - 332
    Refit wide
    FitField "qmask", "quick", 0
    FitField "qring", "quick", 4
    FitField "fmask", "find", 0
    FitField "fring", "find", 4
    v = Split(RawText("cells"), "|")
    For c = 0 To UBound(v)
        FitField Piece("frames", c) & "m", CStr(v(c)), 0
        FitField Piece("frames", c) & "r", CStr(v(c)), 4
    Next c
    If vForm > 0 Then FormPaint
    If IsShown(Ix("tbox")) Then Toast Said(Ix("tbox")), mAct
    mRoom = RoomNow()
    mDue = True
End Sub

Private Sub SetWidth(ByVal r As Range, ByVal px As Double)
    Dim n As Long
    For n = 1 To 3
        If Abs(r.Width - px * PT) < 0.6 Then Exit Sub
        r.ColumnWidth = r.ColumnWidth * px * PT / r.Width
    Next n
End Sub

Private Sub FitField(ByVal shape1 As String, ByVal key As String, ByVal inner As Double)
    Dim r As Range
    Set r = Cel(key)
    Move Ix(shape1), r.Left / PT + inner, r.Top / PT + inner, r.Width / PT - 2 * inner, r.Height / PT - 2 * inner
End Sub

' ---- clicks ---- every shape has the macro Tap; its name says what to do
Public Sub Tap()
    If VarType(Application.Caller) = vbString Then TapOn Application.Caller
End Sub

Public Sub TapOn(ByVal name As String)
    Dim fresh As Boolean
    On Error GoTo bad
    fresh = Not gReady                   ' (what was on the screen is forgotten when a macro was stopped)
    If Not Enter() Then Exit Sub
    If fresh And NumberOf(name) > 0 Then
        If ShGroup(NumberOf(name)) <> "" Then name = ""
    End If
    If name = "" Then
        HideGroup "toast"
    ElseIf name = "tact" Then
        HideGroup "toast"
        If mAct = 2 Then
            FormAgain
        Else
            UndoNow
        End If
    Else
        HideGroup "toast"
        Act name
    End If
    Finish
    Exit Sub
bad:
    Failed Err.Number, Err.Description
    Leave
End Sub

Private Sub Act(ByVal name As String)
    Dim k As Long, n As Long
    k = NumberOf(name)
    Select Case name
    Case "tab1", "tab2", "tab3"
        n = CLng(Right$(name, 1))
        If n <> vTab Then
            vTab = n
            vPast = False
            vPage = 0
            If n <> 2 Then vMonth = MonthStart(vDay)
            PaintAll
        End If
    Case "nav1": Go -1
    Case "nav2"
        vDay = vToday
        vMonth = MonthStart(vToday)
        vPast = False
        vPage = 0
        PaintAll
    Case "nav3": Go 1
    Case "bdata", "nbtn"
        If name = "nbtn" And gSample Then
            EndSample
            gDirty = True
            PaintAll
            Toast Msg("ui.begin"), 0
        Else
            GoSheet SH_DATA
        End If
    Case "bset": GoSheet SH_SET
    Case "dback", "sback", "mback": GoSheet SH_CAL
    Case "msave": ManySave
    Case "mtodo": ManyTodo
    Case "mclear": ManyClear
    Case "dout", "sout": ExportFile
    Case "dinto", "sinto": ImportFile
    Case "bnew", "yadd": StartItem vDay, -1, False
    Case "oadd": StartItem vDay, -1, True
    Case "qph": PickCell "quick"
    Case "fph": PickCell "find"
    Case "fx", "fxi"
        Cel("find").ClearContents
        vFind = ""
        vPage = 0
        PaintAll
    Case "omore"
        vTodoPage = vTodoPage + 1
        PaintSide
    Case "ofold"
        vShowDone = Not vShowDone
        vTodoPage = 0
        PaintSide
    Case "ymore"
        vGoto = vDay
        vTab = 3
        vPast = True
        vMonth = MonthStart(vDay)
        PaintAll
    Case "gx", "gxi"
        FormDrop
        PaintSide
    Case "z1", "z2", "z3", "z4"
        ScopeTap CLng(Right$(name, 1))
    Case "span1", "span2", "span3"
        vSpan = CLng(Piece("spans", CLng(Right$(name, 1)) - 1))
        PaintAll
    Case "wend"
        vSpan = 7
        PaintAll
    Case "wfull"
        vAllHours = Not vAllHours
        PaintAll
    Case "wmore"
        vAllRows = Not vAllRows
        PaintAll
    Case "lmore", "lless"
        vPage = HitM(k)
        If vPage < 0 Then
            vPage = 0
            vPast = True
        End If
        PaintAll
    Case Else
        If k > 0 Then ActOn k, name
    End Select
End Sub

' One of the shapes that are used again and again
Private Sub ActOn(ByVal k As Long, ByVal name As String)
    Dim kind As String
    kind = Left$(name, 2)
    Select Case ShGroup(k)
    Case "form"
        FormTap name
    Case "cover"
        HideGroup "cover"
        PaintAll
    Case "month"
        If vForm = 1 Then
            FormSlot HitD(k), -1
            PickDay HitD(k)
        ElseIf kind = "md" And HitD(k) = vDay Then
            StartItem vDay, -1, False
        Else
            PickDay HitD(k)
        End If
    Case "week"
        If HitI(k) > 0 Then
            EditItem HitI(k), HitD(k)
        ElseIf vForm = 1 Then
            FormSlot HitD(k), IIf(kind = "ws", HitM(k), -1)
            PickDay HitD(k)
        ElseIf kind = "ws" Then
            vDay = HitD(k)
            PaintAll
            StartItem HitD(k), HitM(k), False
        Else
            PickDay HitD(k)
        End If
    Case "toast"
    Case Else
        If kind = "lq" Then
            vCat = ""
            If HitM(k) > 0 Then vCat = CatId(HitM(k))
            vPage = 0
            PaintAll
        ElseIf (kind = "yo" Or kind = "oo" Or kind = "lk") And HitI(k) > 0 Then
            Tick HitI(k), HitD(k)
        ElseIf HitI(k) > 0 Then
            EditItem HitI(k), HitD(k)
        ElseIf HitD(k) > 0 Then
            vTab = 1
            PickDay HitD(k)
        End If
    End Select
End Sub

Private Sub PickDay(ByVal n As Long)
    vDay = n
    vMonth = MonthStart(n)
    PaintAll
End Sub

' One month, week or day on
Private Sub Go(ByVal by1 As Long)
    If vTab = 2 Then
        If vSpan = 1 Then
            vDay = vDay + by1
        Else
            vDay = vDay + by1 * 7
        End If
        vMonth = MonthStart(vDay)
    Else
        vMonth = AddMonths(vMonth, by1)
        vDay = vMonth
        If vMonth = MonthStart(vToday) Then vDay = vToday
        vPage = 0
    End If
    PaintAll
End Sub

' Shows the day of something that was just written
Public Sub Reveal(ByVal n As Long)
    vDay = n
    If vTab <> 3 Or n < vMonth Or n >= AddMonths(vMonth, 3) Then vMonth = MonthStart(n)
End Sub

Private Sub StartItem(ByVal d As Long, ByVal t As Long, ByVal todo As Boolean)
    FormDrop
    FormNew d, t, todo, ""
    FormShow
End Sub

Private Sub EditItem(ByVal i As Long, ByVal d As Long)
    If i > ItN Then Exit Sub
    FormDrop
    FormEdit i, d
    FormShow
End Sub

Private Sub Tick(ByVal i As Long, ByVal d As Long)
    Dim was As Boolean
    was = IsDone(i, d)
    StartChange
    ToggleDone i, d
    If was Then
        gDirty = True
        PaintAll
    Else
        Changed Msg("ui.ticked")
    End If
End Sub

' After every change: draw, say it, offer to take it back
Public Sub Changed(ByVal s As String)
    gDirty = True
    PaintAll
    Toast s, 1
End Sub

Public Sub UndoLast()
    On Error GoTo bad
    If InFront(SH_MANY) Then Exit Sub    ' (there Ctrl+Z means the lines)
    If Not Enter() Then Exit Sub
    HideGroup "toast"
    UndoNow
    Finish
    Exit Sub
bad:
    Failed Err.Number, Err.Description
    Leave
End Sub

Private Sub UndoNow()
    If Not CanUndo() Then Exit Sub
    If vForm > 0 Then FormClose
    UndoChange
    gDirty = True
    PaintAll
    Toast Msg("ui.undone"), 0
End Sub

' ---- the message at the bottom ---- what: 0 only text, 1 undo, 2 open the form again. It stays until the next click
Public Sub Toast(ByVal s As String, ByVal what As Long)
    Dim w As Double, x As Double, k As Long, most As Double
    mAct = what
    most = gW - 80
    If what > 0 Then most = most - 84
    s = Fit(s, most, 10, True)
    w = WidthOf(s, 10, True) + 46
    If what > 0 Then w = w + 80
    x = LX + (gW - w) / 2
    k = Ix("tbox")
    Place k, x, ShY(k), w, ShH(k)
    Say k, s
    k = Ix("tact")
    If what > 0 Then
        Place k, x + w - 92, ShY(k), 84, ShH(k)
        If what = 1 Then
            Say k, Msg("ui.undo")
        Else
            Say k, Msg("ui.again")
        End If
    Else
        Hide k
    End If
End Sub

' ---- cells ---- quick, find, title, d1, t1, d2, t2, until, place, memo
Public Function Cel(ByVal key As String) As Range
    Set Cel = CalSheet().Range(Piece("cell.at", PieceNo("cell.keys", key)))
End Function

Public Sub PickCell(ByVal key As String)
    On Error Resume Next
    If OnCalendar() Then Cel(key).Select
End Sub

' A cell of the form: its value, and whether it can be used
Public Sub CellField(ByVal key As String, ByVal v As Variant, ByVal isOn As Boolean)
    Dim r As Range, c As Long
    Set r = Cel(key)
    If isOn Then c = RGB(241, 242, 245) Else c = WHITE
    If r.Cells(1, 1).Interior.Color <> c Then r.Interior.Color = c
    If r.Cells(1, 1).Locked = isOn Then r.Locked = Not isOn
    If VarType(v) = vbString Then
        If v = "" Then
            If Not IsEmpty(r.Cells(1, 1).Value2) Then r.ClearContents
            Exit Sub
        End If
    End If
    If Not IsEmpty(r.Cells(1, 1).Value2) Then
        If VarType(r.Cells(1, 1).Value2) = vbString And VarType(v) = vbString Then
            If r.Cells(1, 1).Value2 = v Then Exit Sub
        ElseIf VarType(r.Cells(1, 1).Value2) = vbDouble And VarType(v) <> vbString Then
            If Abs(r.Cells(1, 1).Value2 - CDbl(v)) < 0.00001 Then Exit Sub
        End If
    End If
    r.Cells(1, 1).Value = v
End Sub

Private Function Hits(ByVal Target As Range, ByVal key As String) As Boolean
    Hits = Not (Application.Intersect(Target, Cel(key)) Is Nothing)
End Function

' The looks of the cells as the file brings them, read once
Private Sub LearnLooks()
    Dim v As Variant, k As Long, r As Range
    v = Split(RawText("cell.keys"), "|")
    ReDim mLook(0 To UBound(v), 1 To 7)
    For k = 0 To UBound(v)
        Set r = Cel(CStr(v(k))).Cells(1, 1)
        mLook(k, 1) = r.NumberFormat
        mLook(k, 2) = r.Font.Name
        mLook(k, 3) = r.Font.Size
        mLook(k, 4) = r.Font.Bold
        mLook(k, 5) = r.HorizontalAlignment
        mLook(k, 6) = r.VerticalAlignment
        mLook(k, 7) = r.IndentLevel
    Next k
End Sub

' Pasting brings other looks along - even the lock, and then nothing could be typed there any more
Private Sub Mend(ByVal key As String)
    Dim r As Range, k As Long, c As Long, fine As Boolean, one As Range
    k = PieceNo("cell.keys", key)
    c = RGB(241, 242, 245)
    If k < 2 Then c = WHITE
    Set r = Cel(key)
    Set one = r.Cells(1, 1)
    If one.NumberFormat = mLook(k, 1) And one.Font.Size = mLook(k, 3) And one.Font.Color = INK1 Then
        If one.Interior.Color = c And Not one.Locked And one.VerticalAlignment = mLook(k, 6) Then fine = True
    End If
    If fine Then Exit Sub
    If r.Cells.Count > 1 Then
        Application.DisplayAlerts = False        ' (several cells were pasted: the first one stays)
        r.Merge
        Application.DisplayAlerts = True
    End If
    r.NumberFormat = mLook(k, 1)
    r.Font.Name = mLook(k, 2)
    r.Font.Size = mLook(k, 3)
    r.Font.Bold = mLook(k, 4)
    r.Font.Italic = False
    r.Font.Underline = xlUnderlineStyleNone
    r.Font.Strikethrough = False
    r.Font.Color = INK1
    r.HorizontalAlignment = mLook(k, 5)
    r.VerticalAlignment = mLook(k, 6)
    r.IndentLevel = mLook(k, 7)
    r.WrapText = (key = "memo")
    r.Borders.LineStyle = xlNone
    r.Interior.Color = c
    r.Locked = False
End Sub

' Cut and paste would tear a cell out of the form
Public Sub NoCut()
    If Application.CutCopyMode = xlCut Then Application.CutCopyMode = False
End Sub

Public Sub Typed(ByVal Target As Range)
    Dim v As Variant, k As Long, s As String, again As Boolean
    On Error GoTo bad
    If Not Enter() Then Exit Sub
    HideGroup "toast"
    If Hits(Target, "quick") Then
        s = CellText(Cel("quick").Value2)
        Cel("quick").ClearContents
        Mend "quick"
        If IsMany(s) Then
            GoMany s, vDay, False
            s = ""
        End If
        s = OneLine(s, 300)
        If s <> "" Then
            again = FormDrop()
            QuickAdd s
            If again Then FormAgain
        End If
        ShowHints
        PickCell "quick"
    ElseIf Hits(Target, "find") Then
        Mend "find"
        vFind = OneLine(CellText(Cel("find").Value2), 60)
        vPage = 0
        If vFind <> "" Then vTab = 3
        PaintAll
        PickCell "find"
        mSaved = mKept
    ElseIf Hits(Target, "title") And FormIsNew() And IsMany(CellText(Cel("title").Cells(1, 1).Value2)) Then
        s = CellText(Cel("title").Cells(1, 1).Value2)
        Mend "title"
        FormMany s
    ElseIf vForm = 1 Then
        v = Split(RawText("cells"), "|")
        For k = 0 To UBound(v)
            If Hits(Target, CStr(v(k))) And vForm = 1 Then
                Mend CStr(v(k))
                FormTyped CStr(v(k)), Cel(CStr(v(k))).Cells(1, 1).Value2
            End If
        Next k
    End If
    Finish
    Exit Sub
bad:
    Failed Err.Number, Err.Description
    Leave
End Sub

' ---- the other sheets ----
Public Sub GoSheet(ByVal n As Long)
    If n <> SH_CAL Then FormDrop
    SheetAt(n).Activate
    Keys n
    If n = SH_CAL Then
        If mDue Or RoomNow() <> mRoom Then FitScreen
        CatchUp
        PaintAll
    ElseIf n = SH_MANY Then
        CatchUp
        ManyShown
    End If
End Sub

' To the sheet for several items, with lines to begin with. n: the day for lines without one
Public Sub GoMany(ByVal s As String, ByVal n As Long, ByVal todo As Boolean)
    If s <> "" Then ManyAdd s, n, todo
    GoSheet SH_MANY
    If s = "" Then ManyExpect n, todo
End Sub

' What was typed on the other sheets counts from now on
Private Sub CatchUp()
    If Not gStale Then Exit Sub
    FormClose
    LoadAll
    StartChange
    PaintAccent
    gDirty = True
End Sub

Public Sub SheetShown()
    Dim many As Boolean
    On Error GoTo bad
    many = InFront(SH_MANY)
    mKept = ThisWorkbook.Saved
    Keys IIf(many, SH_MANY, IIf(OnCalendar(), SH_CAL, 0))
    If many Then
        If Application.CutCopyMode <> 0 Then                         ' (writing would forget the copied cells)
            ManyExpect vDay, False
            Exit Sub
        End If
    ElseIf Not OnCalendar() Then
        Exit Sub
    ElseIf Not gStale And RoomNow() = mRoom Then
        If Abs(Timer - mPainted) < 2 Then Exit Sub                   ' (just drawn: the file was opened)
        If Application.CutCopyMode = xlCopy Then Exit Sub            ' (so would locking the sheet)
    End If
    If Not Enter() Then Exit Sub
    CatchUp
    If many Then
        ManyShown
    Else
        PaintAll
    End If
    Finish
    Exit Sub
bad:
    Failed Err.Number, Err.Description
    Leave
End Sub

' Something was typed or pasted on the sheet for several items
Public Sub ManyChanged(ByVal Target As Range)
    On Error GoTo bad
    If Not Enter() Then Exit Sub
    CatchUp
    ManyTyped Target
    Finish
    Exit Sub
bad:
    Failed Err.Number, Err.Description
    Leave
End Sub

Public Sub UndoMany()
    On Error GoTo bad
    If Not InFront(SH_MANY) Then Exit Sub
    If Not Enter() Then Exit Sub
    ManyUndo
    Finish
    Exit Sub
bad:
    Failed Err.Number, Err.Description
    Leave
End Sub

Public Sub OtherSheetTyped()
    If Not gQuiet Then gStale = True
End Sub

' ---- keys ---- n: the sheet in front, 0 = another one
Public Sub Keys(ByVal n As Long)
    Dim save1 As String
    If n = SH_CAL Or n = SH_MANY Then save1 = "KeySave"
    SetKey "^~", save1
    SetKey "^{ENTER}", save1
    SetKey "{PGUP}", IIf(n = SH_CAL, "KeyPrev", "")
    SetKey "{PGDN}", IIf(n = SH_CAL, "KeyNext", "")
    SetKey "{INSERT}", IIf(n = SH_CAL, "KeyNew", "")
    SetKey "{ESC}", IIf(n = SH_CAL, "KeyEsc", "")
    SetKey "^v", IIf(n = SH_CAL, "KeyPaste", "")
End Sub

Public Sub KeyPrev()
    TapOn "nav1"
End Sub

Public Sub KeyNext()
    TapOn "nav3"
End Sub

Public Sub KeyNew()
    TapOn "bnew"
End Sub

Public Sub KeySave()
    If InFront(SH_MANY) Then
        TapOn "msave"
    ElseIf vForm = 1 Then
        TapOn "fsave"
    End If
End Sub

' Ctrl+V on the calendar. Several lines do not fit into a cell (Excel refuses them): they go to the sheet for that
Public Sub KeyPaste()
    Dim way As Long, n As Long, todo As Boolean
    On Error GoTo bad
    If PasteHere() Then Exit Sub         ' (what was pasted then arrives in Typed, or in ManyChanged)
    If Not HasText() Then Exit Sub
    If CursorIn(Cel("quick")) Then way = 1
    If CursorIn(Cel("title")) And FormIsNew() Then way = 2
    If way = 0 Then
        If Not Enter() Then Exit Sub
        Toast Msg("ui.nopaste"), 0
        Finish
        Exit Sub
    End If
    n = vDay
    If way = 2 Then
        n = FormDay()
        todo = FormTodo()
    End If
    SheetAt(SH_MANY).Activate            ' (raises SheetShown)
    ManyExpect n, todo
    ManySelect
    PasteHere
    If way = 1 Then Exit Sub
    If Not Enter() Then Exit Sub
    FormDrop
    Finish
    Exit Sub
bad:
    Failed Err.Number, Err.Description
    Leave
End Sub

Public Sub KeyEsc()
    If vForm = 2 Then
        TapOn "z4"
    ElseIf vForm = 1 Then
        TapOn "gx"
    ElseIf gReady Then
        TapOn "tbox"
    End If
End Sub

' ---- files ----
Public Sub Notice(ByVal s As String)
    If OnCalendar() Or gNow > 0 Then
        Toast s, 0
    Else
        Application.ScreenUpdating = True
        MsgBox s, 64, Msg("ui.name")
    End If
End Sub

Private Sub ExportFile()
    Dim path As String
    If gStale Then
        LoadAll
        StartChange
    End If
    If gSample Or ItN = 0 Then
        Notice Msg("ui.nothing")
        Exit Sub
    End If
    path = AskSave(Msg("ui.export"), Msg("ui.csv") & " (*.csv),*.csv", Msg("ui.name") & " " & Iso(vToday) & ".csv")
    If path = "" Then Exit Sub
    If ExportTo(path) Then
        Notice Msg("ui.exported", CStr(ItN))
    Else
        Notice Msg("ui.notwritten")
    End If
End Sub

Private Function ExportTo(ByVal path As String) As Boolean
    On Error GoTo bad
    WriteFile path, FileText()
    ExportTo = True
bad:
End Function

Private Sub ImportFile()
    Dim path As String
    path = AskOpen(Msg("ui.import"), Msg("ui.csv") & " (*.csv;*.txt;*.tsv),*.csv;*.txt;*.tsv")
    If path <> "" Then ImportFrom path
End Sub

Public Sub ImportFrom(ByVal path As String)
    Dim s As String, skip As String
    If gStale Then LoadAll
    If Not ImportText(ReadFile(path)) Then
        Notice Msg("ui.notcsv")
        Exit Sub
    End If
    GoSheet SH_CAL
    If InNew > 0 Then s = Msg("ui.innew", CStr(InNew))
    If InChanged > 0 Then s = Joined(s, Msg("ui.inchanged", CStr(InChanged)))
    If InSame > 0 Then skip = Msg("ui.insame", CStr(InSame))
    If InBad > 0 Then skip = Joined(skip, Msg("ui.inbad", CStr(InBad)))
    If s = "" Then
        If skip <> "" Then skip = " (" & skip & ")"
        Toast Msg("ui.nonew") & skip, 0
    Else
        If skip <> "" Then skip = " (" & Msg("ui.skipped", skip) & ")"
        Changed Msg("ui.imported", s) & skip
    End If
End Sub

' ---- saving ---- the stored file shows the card "how to allow macros" on top; it is taken away again at once
Private Sub Cover(ByVal isOn As Boolean)
    If isOn Then
        ShowGroup "cover"
        ThisWorkbook.Worksheets("_APP").Range("K2").Value = vTab
        ThisWorkbook.Worksheets("_APP").Range("K3").Value = vSpan
    Else
        HideGroup "cover"
    End If
End Sub

Private Sub SaveNow()
    Dim fine As Boolean
    If CannotSave() Then Exit Sub
    Cover True
    Locked
    fine = SaveBook()
    CalSheet().Unprotect
    Cover False
    If fine Then
        mSaved = True                    ' (Leave tells Excel, after the sheet is locked again)
        gDirty = False
    Else
        Toast Msg("ui.notsaved"), 0
    End If
End Sub

' Once a day, before anything is changed: a copy of the file as it was until then
Private Sub KeepCopy()
    Dim path As String
    On Error Resume Next
    path = CopyDue(Not mSaved And Not mKept)
    If path = "" Then Exit Sub
    Cover True
    Locked
    mSay = StoreCopy(path)
    CalSheet().Unprotect
    Cover False
End Sub

Private Function SaveBook() As Boolean
    On Error GoTo bad
    Application.DisplayAlerts = False
    SaveFile
    SaveBook = True
bad:
    Application.DisplayAlerts = True
End Function

' The user saves
Public Sub BeforeSaving()
    On Error Resume Next
    If mBusy Then Exit Sub
    If Not gReady Then Exit Sub
    Application.ScreenUpdating = False
    CalSheet().Unprotect
    Cover True
    Locked
End Sub

Public Sub AfterSaving(ByVal fine As Boolean)
    On Error Resume Next
    If mBusy Then Exit Sub
    If gReady Then
        CalSheet().Unprotect
        Cover False
        Locked
    End If
    Application.ScreenUpdating = True
    If fine Then ThisWorkbook.Saved = True
    mKept = ThisWorkbook.Saved
End Sub
