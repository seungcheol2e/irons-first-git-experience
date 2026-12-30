Option Explicit
' The form for one item. The typing is done in cells, everything around them is shapes.
' As in the web app the title also reads a whole sentence ("tomorrow 3 pm meeting 1 hour"): date, time, category and place
' go to their fields. A field that was changed by hand is left alone after that; "as it is" takes the sentence as the title.

Public vForm As Long                     ' 0 closed, 1 open, 2 asking how far a change goes

Private Const BASE1 As Long = -4         ' what was given or set by hand; slot FORM = with what was read from the title
Private fItem As Long                    ' the item, 0 = a new one
Private fOn As Long                      ' the day of a repeat that was clicked
Private fRaw As String                   ' the title as it was typed
Private fPlain As Boolean                ' do not read it
Private fRead As Boolean                 ' something was read
Private fPre As Boolean                  ' the time came from the timetable
Private hKind As Boolean                 ' set by hand:
Private hWhen As Boolean
Private hCat As Boolean
Private hRep As Boolean
Private hPlace As Boolean
Private fTouched As Boolean              ' something was changed since it was opened
Private fCopy As Boolean                 ' a new item that began as a copy
Private fCatAt As Long                   ' the first category on the page
Private fCatTurn As Boolean              ' the page was just turned
Private Const CAT_W As Double = 332      ' width of the two lines of categories,
Private Const CAT_W2 As Double = 271     ' and of the second one beside the button that turns the page
Private Const KEEP1 As Long = -5         ' what was in a form that was closed without saving
Private kItem As Long
Private kOn As Long
Private kId As String
Private kRaw As String
Private kPlain As Boolean
Private kPre As Boolean
Private kHands As Long
Private zWhat As Long                    ' the question: 1 for saving, 2 for deleting
Private zScope(1 To 3) As Long

' ---- opening ---- t: minutes, -1 = no time given; -2 = an all-day item unless the text says otherwise
Public Sub FormNew(ByVal d As Long, ByVal t As Long, ByVal todo As Boolean, ByVal text As String)
    fItem = 0
    fOn = 0
    fRaw = text
    fPlain = False
    fPre = (t >= 0)
    ClearHands
    Blank BASE1
    It(BASE1).cat = CatId(1)
    It(BASE1).todo = todo
    It(BASE1).d1 = d
    It(BASE1).d2 = d
    If fPre Then
        It(BASE1).allDay = False
        It(BASE1).t1 = t
        SetEnd BASE1, 60
    ElseIf Not todo And t = -1 Then
        DefaultTime BASE1
    End If
    FormRead
End Sub

Public Sub FormEdit(ByVal i As Long, ByVal onDay1 As Long)
    Dim span As Long
    fItem = i
    fOn = onDay1
    fRaw = It(i).title
    fPlain = True
    fPre = False
    ClearHands
    CopyItem i, BASE1
    span = It(i).d2 - It(i).d1
    It(BASE1).d1 = onDay1
    It(BASE1).d2 = onDay1 + span
    CopyItem BASE1, OLD1
    Normalize OLD1
    FormRead
End Sub

' A new item is being typed (not a copy of another one)
Public Function FormIsNew() As Boolean
    FormIsNew = (vForm = 1 And fItem = 0 And Not fCopy)
End Function

' For which day, and whether it is a to-do - without what was read from the title
Public Function FormDay() As Long
    FormDay = It(BASE1).d1
End Function

Public Function FormTodo() As Boolean
    FormTodo = (It(FORM).todo And Not fRead)
End Function

Private Sub ClearHands()
    fTouched = False
    fCopy = False
    hKind = False
    hWhen = False
    hCat = False
    hRep = False
    hPlace = False
End Sub

' Without a time: the next full hour today, the beginning of work on another day
Private Sub DefaultTime(ByVal i As Long)
    It(i).allDay = False
    It(i).t1 = gWork1
    If It(i).d1 = vToday Then It(i).t1 = MinL(1380, (NowMin() \ 60 + 1) * 60)
    SetEnd i, 60
End Sub

Private Sub SetEnd(ByVal i As Long, ByVal size As Long)
    Dim e As Long
    e = It(i).t1 + size
    It(i).d2 = It(i).d1 + e \ 1440
    It(i).t2 = e Mod 1440
End Sub

Private Function SizeOf(ByVal i As Long) As Long
    SizeOf = (It(i).d2 - It(i).d1) * 1440 + MaxL(It(i).t2, 0) - MaxL(It(i).t1, 0)
End Function

' ---- the title is read again after every change ----
Private Sub FormRead()
    Dim gap As Long
    CopyItem BASE1, FORM
    fRead = False
    If Not fPlain And Trim$(fRaw) <> "" Then
        ReadLine fRaw, It(BASE1).d1, gWork1, gWork2
        fRead = PFound
        If Not hCat Then It(FORM).cat = It(READ1).cat
    End If
    If fRead Then
        If Not hKind And It(READ1).todo Then It(FORM).todo = True
        If Not hWhen And (PHasDate Or PHasTime) Then
            If PHasTime Or Not fPre Then
                It(FORM).d1 = It(READ1).d1
                It(FORM).d2 = It(READ1).d2
                It(FORM).allDay = It(READ1).allDay
                It(FORM).t1 = It(READ1).t1
                It(FORM).t2 = It(READ1).t2
            Else
                gap = It(FORM).d2 - It(FORM).d1
                It(FORM).d1 = It(READ1).d1
                It(FORM).d2 = It(READ1).d1 + gap
            End If
        End If
        If Not hWhen And PHasRepeat And Not PHasDate Then
            It(FORM).d1 = It(READ1).d1
            It(FORM).d2 = It(READ1).d2
            If Not PHasTime And Not fPre Then
                It(FORM).allDay = True
                It(FORM).t1 = -1
                It(FORM).t2 = -1
            End If
        End If
        If Not hRep And PHasRepeat Then
            It(FORM).rep = It(READ1).rep
            It(FORM).days = It(READ1).days
            It(FORM).till = It(READ1).till
        End If
        If Not hPlace And PHasPlace Then It(FORM).place = It(READ1).place
        It(FORM).title = It(READ1).title
    Else
        It(FORM).title = OneLine(fRaw, 100)
    End If
End Sub

' Before a field is changed by hand: go on from what is shown, and leave the group alone from now on
Private Sub HandWhen()
    hWhen = True
    It(BASE1).d1 = It(FORM).d1
    It(BASE1).t1 = It(FORM).t1
    It(BASE1).d2 = It(FORM).d2
    It(BASE1).t2 = It(FORM).t2
    It(BASE1).allDay = It(FORM).allDay
    It(BASE1).days = It(FORM).days
End Sub

Private Sub HandRepeat()
    hRep = True
    It(BASE1).rep = It(FORM).rep
    It(BASE1).days = It(FORM).days
    It(BASE1).till = It(FORM).till
End Sub

Private Sub SetStart(ByVal n As Long)
    Dim gap As Long
    HandWhen
    gap = It(BASE1).d2 - It(BASE1).d1
    If It(BASE1).days = Bit(DowOf(It(BASE1).d1)) Then It(BASE1).days = Bit(DowOf(n))
    It(BASE1).d1 = n
    It(BASE1).d2 = n + gap
End Sub

Private Sub SetTime(ByVal t As Long)
    Dim size As Long
    HandWhen
    If It(BASE1).todo Or It(FORM).todo Then
        It(BASE1).t1 = t
        It(BASE1).allDay = (t < 0)
    ElseIf t >= 0 Then
        size = SizeOf(BASE1)
        It(BASE1).t1 = t
        SetEnd BASE1, size
    End If
End Sub

Private Sub SetLast(ByVal n As Long)
    HandWhen
    It(BASE1).d2 = n
    If n < It(BASE1).d1 Then It(BASE1).d1 = n
    FixEnd
End Sub

' The end is never before the start: 22:00 - 02:00 ends on the next day
Private Sub FixEnd()
    If It(BASE1).todo Or It(BASE1).allDay Then Exit Sub
    If SizeOf(BASE1) > 0 Then Exit Sub
    It(BASE1).d2 = It(BASE1).d1
    If It(BASE1).t2 <= It(BASE1).t1 Then It(BASE1).d2 = It(BASE1).d1 + 1
End Sub

' ---- a cell of the form was typed in ---- key: title, d1, t1, d2, t2, until, place, memo
Public Sub FormTyped(ByVal key As String, ByVal v As Variant)
    Dim n As Long, wrong As Boolean
    fTouched = True
    Select Case key
    Case "title"
        fRaw = OneLine(CellText(v), 200)
        If fRaw = "" Then fPlain = (fItem > 0)
    Case "d1"
        n = DayFrom(v)
        If n > 0 Then
            SetStart n
        Else
            wrong = True
        End If
    Case "t1"
        n = TimeFrom(v, -1)              ' (-1 when it is empty: a to-do needs no time)
        If (n >= 0 And n < 1440) Or (CellText(v) = "" And It(FORM).todo) Then
            SetTime n
        Else
            wrong = True
        End If
    Case "d2"
        n = DayFrom(v)
        If n > 0 Then
            SetLast n
        Else
            wrong = True
        End If
    Case "t2"
        n = TimeFrom(v, It(FORM).t1)
        If n >= 0 Then
            HandWhen
            ' (an end after midnight that is moved behind the start comes back to the same day)
            If It(BASE1).d2 = It(BASE1).d1 + 1 And SizeOf(BASE1) < 1440 And n Mod 1440 > It(BASE1).t1 Then It(BASE1).d2 = It(BASE1).d1
            It(BASE1).t2 = n Mod 1440
            FixEnd
        Else
            wrong = True
        End If
    Case "until"
        n = DayFrom(v)
        If n > 0 Or CellText(v) = "" Then
            HandRepeat
            It(BASE1).till = n
            If n > 0 And n < It(FORM).d1 Then
                It(BASE1).till = 0
                wrong = True
            End If
        Else
            wrong = True
        End If
    Case "place"
        hPlace = True
        It(BASE1).place = OneLine(CellText(v), 80)
    Case "memo"
        It(BASE1).memo = Replace(Replace(CellText(v), vbCrLf, vbLf), vbCr, vbLf)
    End Select
    FormRead
    FormPaint
    If wrong Then
        If key = "t1" Or key = "t2" Then
            Toast Msg("ui.badtime"), 0
        Else
            Toast Msg("ui.badday"), 0
        End If
    End If
End Sub

' A date cell also takes words like "next Tuesday"
Private Function DayFrom(ByVal v As Variant) As Long
    DayFrom = CellDay(v)
    If DayFrom > 0 Or CellText(v) = "" Then Exit Function
    ReadLine CellText(v), vToday, gWork1, gWork2
    If PHasDate Then DayFrom = It(READ1).d1
End Function

' A time cell too: "half past nine", and a bare 3 is in the afternoon like in the line on top. after = the start, for an end
Private Function TimeFrom(ByVal v As Variant, ByVal after As Long) As Long
    Dim s As String, bare As Boolean
    TimeFrom = CellMin(v)
    s = CellText(v)
    If s = "" Then Exit Function
    If TimeFrom >= 60 And TimeFrom <= 720 Then bare = (s = CStr(TimeFrom \ 60))
    If TimeFrom >= 0 And Not bare Then Exit Function
    If bare Then s = Msg("u.oclock", s)
    ReadLine s, vToday, gWork1, gWork2
    If Not PHasTime Then Exit Function
    TimeFrom = It(READ1).t1
    If after < 0 Then Exit Function
    ReadLine HM(after) & "~" & s, vToday, gWork1, gWork2
    If PHasTime Then TimeFrom = It(READ1).t2
End Function

' ---- a shape of the form was clicked ----
Public Sub FormTap(ByVal name As String)
    Dim n As Long, e As Long
    n = CLng(Val(Mid$(name, 3)))
    Select Case Left$(name, 2)
    Case "fq"
        If n = 1 Then
            FormCopy
        ElseIf Not hRep Then
            FormLater n - 1
        End If
        Exit Sub
    Case "fm"
        FormMany fRaw
        Exit Sub
    Case "fk"
        hKind = True
        It(BASE1).todo = (n = 2)
    Case "fc", "fd"
        If name = "fdel" Then
            FormDelete
            Exit Sub
        ElseIf name = "fcmore" Then
            fCatAt = CatsTo(fCatAt, CAT_W2) + 1
            If fCatAt > CatN Then fCatAt = 1
            fCatTurn = True
            FormPaint
            Exit Sub
        End If
        hCat = True
        It(BASE1).cat = CatId(n)
    Case "fs"
        If name = "fsave" Then
            FormSave
            Exit Sub
        End If
        SetStart It(FORM).d1 + IIf(n = 1, -1, 1)
    Case "fu"
        If name = "fuph" Then
            PickCell "until"
            Exit Sub
        End If
        If It(FORM).t1 < 0 Then
            SetTime gWork2
        Else
            SetTime MaxL(MinL(It(FORM).t1 + IIf(n = 1, -30, 30), 1410), 0)
        End If
    Case "fe"
        SetLast MaxL(It(FORM).d2 + IIf(n = 1, -1, 1), It(FORM).d1)
    Case "fv"
        e = SizeOf(FORM) + IIf(n = 1, -30, 30)
        HandWhen
        SetEnd BASE1, MaxL(e, 15)
    Case "fa"
        HandWhen
        If It(FORM).allDay Then
            If It(FORM).t1 < 0 Then
                DefaultTime BASE1
            Else
                It(BASE1).allDay = False
                FixEnd
            End If
        Else
            It(BASE1).allDay = True
        End If
    Case "fr"
        If name = "fraw" Then
            fPlain = True
        Else
            HandRepeat
            It(BASE1).rep = n - 1
            If (n = 4 Or n = 5) And It(BASE1).days = 0 Then It(BASE1).days = Bit(DowOf(It(FORM).d1))
        End If
    Case "fw"
        HandRepeat
        n = n Mod 7
        If HasBit(It(BASE1).days, n) Then
            If It(BASE1).days <> Bit(n) Then It(BASE1).days = It(BASE1).days - Bit(n)
        Else
            It(BASE1).days = It(BASE1).days + Bit(n)
        End If
    Case "ft"
        PickCell "title"
        Exit Sub
    End Select
    fTouched = True
    FormRead
    FormPaint
End Sub

' A day (and time) was clicked in the calendar while the form is open
Public Sub FormSlot(ByVal d As Long, ByVal t As Long)
    SetStart d
    FormRead
    If t >= 0 And Not It(FORM).allDay Then SetTime t
    fTouched = True
    FormRead
    FormPaint
End Sub

' ---- closing without saving ---- what was typed can be brought back. True: something was typed
Public Function FormDrop() As Boolean
    If vForm = 0 Then Exit Function
    FormDrop = (fTouched And Trim$(fRaw) <> "")
    If FormDrop Then
        CopyItem BASE1, KEEP1
        kItem = fItem
        kId = ""
        If fItem > 0 Then kId = It(fItem).id
        kOn = fOn
        kRaw = fRaw
        kPlain = fPlain
        kPre = fPre
        kHands = IIf(hKind, 1, 0) + IIf(hWhen, 2, 0) + IIf(hCat, 4, 0) + IIf(hRep, 8, 0) + IIf(hPlace, 16, 0)
    End If
    FormClose
    If FormDrop Then Toast Msg("ui.dropped"), 2
End Function

Public Sub FormAgain()
    If kItem > ItN Then Exit Sub
    If kItem > 0 Then
        If It(kItem).id <> kId Then Exit Sub               ' that item is not there any more
    End If
    CopyItem KEEP1, BASE1
    fItem = kItem
    fOn = kOn
    fRaw = kRaw
    fPlain = kPlain
    fPre = kPre
    fCopy = False
    hKind = (kHands Mod 2 = 1)
    hWhen = ((kHands \ 2) Mod 2 = 1)
    hCat = ((kHands \ 4) Mod 2 = 1)
    hRep = ((kHands \ 8) Mod 2 = 1)
    hPlace = ((kHands \ 16) Mod 2 = 1)
    fTouched = True
    FormRead
    FormShow
End Sub

' Several items at once: what was typed goes along
Public Sub FormMany(ByVal s As String)
    Dim n As Long, todo As Boolean
    n = FormDay()
    todo = FormTodo()
    FormClose
    GoMany s, n, todo
End Sub

' ---- at once ---- one more of the same: a new item that still has to be given its day
Private Sub FormCopy()
    CopyItem FORM, BASE1
    fRaw = It(FORM).title
    fPlain = True
    fPre = False
    fItem = 0
    fOn = 0
    ClearHands
    fCopy = True
    It(BASE1).id = ""
    It(BASE1).rep = 0
    It(BASE1).days = 0
    It(BASE1).till = 0
    It(BASE1).skip = ""
    It(BASE1).done = ""
    FormRead
    FormPaint
    PickCell "d1"
End Sub

' Put off: n = 1 a day, 2 a week. What was typed goes along; of a repeat only this one is moved
Private Sub FormLater(ByVal n As Long)
    Dim gap As Long, s As String
    If Not FormReady() Then Exit Sub
    gap = LaterDay(It(FORM).d1, n) - It(FORM).d1
    It(FORM).d1 = It(FORM).d1 + gap
    It(FORM).d2 = It(FORM).d2 + gap
    s = MdwText(It(FORM).d1)
    If It(FORM).t1 >= 0 Then s = s & " " & HM(It(FORM).t1)
    If It(fItem).rep > 0 Then s = Msg("ui.onlythis") & " " & s
    StartChange
    SaveItem fItem, fOn, FORM, 0
    FormClose
    Changed Msg("ui.movedto", s)
End Sub

' ---- saving and deleting ----
Private Function FormReady() As Boolean
    FormRead
    If It(FORM).title = "" Then It(FORM).title = CatName(CatNo(It(FORM).cat))
    FormReady = Normalize(FORM)
End Function

Public Sub FormSave()
    If Not FormReady() Then Exit Sub
    If fItem = 0 Then
        FormWrite 2
    ElseIf SameItem(OLD1, FORM) Then
        FormClose
        PaintAll
    ElseIf It(fItem).rep = 0 Then
        FormWrite 2
    ElseIf It(OLD1).rep <> It(FORM).rep Or It(OLD1).days <> It(FORM).days Or It(OLD1).till <> It(FORM).till Then
        AskScope 1, False                ' another rhythm cannot be for one day only
    Else
        AskScope 1, True
    End If
End Sub

Private Sub FormDelete()
    If fItem = 0 Then Exit Sub
    If It(fItem).rep = 0 Then
        FormRemove 2
    Else
        AskScope 2, True
    End If
End Sub

Private Function SameItem(ByVal a As Long, ByVal b As Long) As Boolean
    If It(a).todo <> It(b).todo Or It(a).title <> It(b).title Or It(a).cat <> It(b).cat Or It(a).allDay <> It(b).allDay Then Exit Function
    If It(a).d1 <> It(b).d1 Or It(a).t1 <> It(b).t1 Or It(a).d2 <> It(b).d2 Or It(a).t2 <> It(b).t2 Then Exit Function
    If It(a).rep <> It(b).rep Or It(a).days <> It(b).days Or It(a).till <> It(b).till Then Exit Function
    SameItem = (It(a).place = It(b).place And It(a).memo = It(b).memo)
End Function

Private Sub FormWrite(ByVal scope As Long)
    Dim i As Long, s As String, d As Long
    If fItem = 0 Then EndSample
    d = It(FORM).d1                      ' (saving a whole repeat moves it to the first day)
    StartChange
    i = SaveItem(fItem, fOn, FORM, scope)
    If fItem = 0 Then
        s = "ui.wrote"
        If It(i).todo Then s = "ui.wrotetodo"
        s = Msg(s, Brief(i), Described(i))
    Else
        s = Msg("ui.changed")
    End If
    Reveal d
    FormClose
    Changed s
End Sub

' A title in a message: the end of the message has to stay on the screen
Private Function Brief(ByVal i As Long) As String
    Brief = Fit(NameOf(i), 260, 10, True)
End Function

Private Sub FormRemove(ByVal scope As Long)
    Dim s As String
    s = Brief(fItem)
    StartChange
    RemoveItem fItem, fOn, scope
    FormClose
    Changed Msg("ui.removed", s)
End Sub

' One line of text -> an item at once
Public Sub QuickAdd(ByVal text As String)
    FormNew vDay, -2, False, text
    FormSave
End Sub

' "Dec 30 Wednesday 10:00 - 11:00, every week ..., place"
Public Function Described(ByVal i As Long) As String
    Dim s As String, r As String
    s = MdwText(It(i).d1)
    If It(i).todo Then
        If It(i).t1 >= 0 Then s = s & " " & HM(It(i).t1)
    ElseIf It(i).allDay Then
        If It(i).d2 > It(i).d1 Then
            s = s & Msg("dash") & MdwText(It(i).d2)
        Else
            s = s & " " & Msg("ui.allday")
        End If
    Else
        s = s & " " & HM(It(i).t1) & Msg("dash")
        If It(i).d2 > It(i).d1 And Not (It(i).d2 = It(i).d1 + 1 And It(i).t2 <= It(i).t1) Then s = s & MdText(It(i).d2) & " "
        s = s & HM(It(i).t2)
    End If
    If It(i).rep > 0 Then
        r = RepeatText(i)
        If It(i).till > 0 Then r = r & Msg("ui.until", MdText(It(i).till))
    End If
    Described = Joined(s, r)
End Function

' ---- a repeat: how far does it go? ----
Private Sub AskScope(ByVal what As Long, ByVal alone As Boolean)
    Dim n As Long, k As Long
    vForm = 2
    zWhat = what
    If alone Then
        n = 1
        zScope(1) = 0
    End If
    zScope(n + 1) = 1
    zScope(n + 2) = 2
    ShowGroup "scope"
    If what = 1 Then
        Say Ix("zt"), Msg("ui.askchange")
    Else
        Say Ix("zt"), Msg("ui.askdelete")
    End If
    Say Ix("zs"), Msg("ui.isrepeat") & vbCr & Joined(MdwText(fOn), RepeatText(fItem))
    For k = 1 To 3
        If k <= n + 2 Then
            Say Ix("z" & k), Piece("ui.scopes", zScope(k))
        Else
            Hide Ix("z" & k)
        End If
    Next k
    Say Ix("z4"), Msg("ui.cancel")
End Sub

Public Sub ScopeTap(ByVal n As Long)
    HideGroup "scope"
    vForm = 1
    If n = 4 Then
        FormRead
        FormPaint
    ElseIf zWhat = 1 Then
        FormWrite zScope(n)
    Else
        FormRemove zScope(n)
    End If
End Sub

' ---- drawing ----
Public Sub FormShow()
    vForm = 1
    HideGroup "side"
    HideGroup "scope"
    ShowGroup "form"
    FormPaint
    PickCell "title"
End Sub

Public Sub FormClose()
    Dim v As Variant, k As Long
    If vForm = 0 Then Exit Sub
    vForm = 0
    HideGroup "form"
    HideGroup "scope"
    v = Split(RawText("cells"), "|")
    For k = 0 To UBound(v)
        CellField CStr(v(k)), "", False
    Next k
    PickCell "quick"
End Sub

Public Sub FormPaint()
    Dim x As Double, k As Long, n As Long, s As String, note As String, todo As Boolean, timed As Boolean, rep As Long
    x = PanelX() + 16
    todo = It(FORM).todo
    rep = It(FORM).rep
    timed = (todo Or Not It(FORM).allDay)
    If fCopy Then
        s = Msg("ui.copyitem")
    ElseIf fItem = 0 Then
        s = Msg("ui.newitem")
    ElseIf It(fItem).todo Then
        s = Msg("kind.todo")
    Else
        s = Msg("kind.event")
    End If
    Say Ix("ghead"), s
    ShowIf Ix("fmany"), (fItem = 0 And Not fCopy)
    PaintQuick
    CellField "title", fRaw, True
    Field "ft", True
    If fRaw = "" Then
        If fItem = 0 Then
            Say Ix("ftph"), Msg("ui.titlehint")
        Else
            Say Ix("ftph"), Msg("ui.title")
        End If
    Else
        Hide Ix("ftph")
    End If
    If fRead Then
        s = It(FORM).title
        If s = "" Then s = CatName(CatNo(It(FORM).cat))
        note = Joined(Described(FORM), It(FORM).place)
        If WidthOf(note, 9, True) > 308 Then note = Described(FORM)
        Say Ix("fnote"), Fit(s, 232, 9, True) & vbCr & Fit(note, 308, 9, True)
        Show Ix("fraw")
    Else
        Hide Ix("fnote")
        Hide Ix("fraw")
    End If
    k = Ix("fkon")
    If todo Then
        Place k, PinX(Ix("fk2")), ShY(k), ShW(k), ShH(k)
    Else
        Place k, PinX(Ix("fk1")), ShY(k), ShW(k), ShH(k)
    End If
    PaintCats x
    ' when
    If todo Then
        Say Ix("fl1"), Msg("ui.due")
    Else
        Say Ix("fl1"), Msg("ui.start")
    End If
    CellField "d1", It(FORM).d1, True
    ShowPair "fu", timed
    Field "f2", timed
    If timed And It(FORM).t1 >= 0 Then
        CellField "t1", It(FORM).t1 / 1440#, True
    Else
        CellField "t1", "", timed
    End If
    ShowIf Ix("fall"), Not todo
    ShowIf Ix("fallp"), Not todo
    ShowIf Ix("fallk"), Not todo
    If Not todo Then
        k = Ix("fallk")
        If It(FORM).allDay Then
            Paint Ix("fallp"), Accent(), 0
            Move k, PinX(k) + 14, ShY(k), ShW(k), ShH(k)
        Else
            Paint Ix("fallp"), RGB(217, 218, 223), 0
            Move k, PinX(k), ShY(k), ShW(k), ShH(k)
        End If
    End If
    ' the end
    ShowPair "fe", Not todo
    ShowPair "fv", Not todo And timed
    Field "f3", Not todo
    Field "f4", Not todo And timed
    If todo Then
        Hide Ix("fl2")
        Hide Ix("flen")
        CellField "d2", "", False
        CellField "t2", "", False
    Else
        Say Ix("fl2"), Msg("ui.end")
        Say Ix("flen"), LengthText()
        CellField "d2", It(FORM).d2, True
        If timed Then
            CellField "t2", MaxL(It(FORM).t2, 0) / 1440#, True
        Else
            CellField "t2", "", False
        End If
    End If
    ' repeat
    For n = 1 To 8
        Pill Ix("fr" & n), (n = rep + 1), Accent()
    Next n
    For n = 1 To 7
        ShowIf Ix("fw" & n), (rep = 3 Or rep = 4)
        If rep = 3 Or rep = 4 Then Pill Ix("fw" & n), HasBit(It(FORM).days, n Mod 7), Accent()
    Next n
    ShowIf Ix("fl4"), rep > 0
    Field "f5", rep > 0
    If rep > 0 Then
        Say Ix("frep"), Folded(RepeatText(FORM), 180, 9.5, True, 2)
        If It(FORM).till > 0 Then
            CellField "until", It(FORM).till, True
            Hide Ix("fuph")
        Else
            CellField "until", "", True
            Say Ix("fuph"), Msg("ui.forever")
        End If
    Else
        Hide Ix("frep")
        Hide Ix("fuph")
        CellField "until", "", False
    End If
    CellField "place", It(FORM).place, True
    CellField "memo", It(FORM).memo, True
    k = Ix("fsave")
    If fItem = 0 Then
        Place k, PinX(k), ShY(k), 332, ShH(k)
        Hide Ix("fdel")
    Else
        Place k, PinX(k), ShY(k), ShW(k), ShH(k)
        Show Ix("fdel")
    End If
End Sub

' "One more" and the two buttons to put it off, below the title of an item that is there already
Private Sub PaintQuick()
    Dim n As Long, k As Long, t As Long, last As Long, d As Long
    If fItem > 0 Then last = 3
    If last > 0 Then
        If It(fItem).todo And IsDone(fItem, fOn) Then last = 1
    End If
    For n = 1 To 3
        k = Ix("fq" & n)
        t = Ix("fq" & n & "t")
        ShowIf k, n <= last
        ShowIf t, n <= last
        If n > 1 And n <= last Then
            d = LaterDay(It(FORM).d1, n - 1)
            Say k, LaterText(It(FORM).d1, n - 1)
            Say t, MdText(d) & " " & DowText(DowOf(d))
            ' (while the repeat is being changed nobody could say which one is put off)
            Ink k, IIf(hRep, PALE, INK1)
            Ink t, IIf(hRep, PALE, MUTED)
        End If
    Next n
End Sub

Private Function LengthText() As String
    If It(FORM).allDay Then
        LengthText = Msg("ui.days", CStr(It(FORM).d2 - It(FORM).d1 + 1))
    Else
        LengthText = DurText(SizeOf(FORM))
    End If
End Function

Private Function CatWide(ByVal c As Long) As Double
    CatWide = WidthOf(CatName(c), 9, True) + 31
End Function

' The last category for which there is room in two lines that begin with category a; room2 = width of the second line
Private Function CatsTo(ByVal a As Long, ByVal room2 As Double) As Long
    Dim c As Long, line1 As Long, px As Double, room As Double
    room = CAT_W
    CatsTo = CatN
    For c = a To CatN
        If px + CatWide(c) > room Then
            line1 = line1 + 1
            px = 0
            room = room2
            If line1 = 2 Then
                CatsTo = c - 1
                Exit Function
            End If
        End If
        px = px + CatWide(c) + 5
    Next c
End Function

' The categories in two lines, as wide as their names. When there are more, the last button turns the page
Private Sub PaintCats(ByVal x As Double)
    Dim c As Long, kc As Long, kd As Long, w As Double, px As Double, y As Double, room As Double, sel As Long, last As Long, paged As Boolean
    sel = CatNo(It(FORM).cat)
    paged = (CatsTo(1, CAT_W) < CatN)
    If Not paged Then
        fCatAt = 1
    ElseIf Not fCatTurn Then             ' the chosen one has to be seen
        fCatAt = 1
        Do While CatsTo(fCatAt, CAT_W2) < sel
            fCatAt = CatsTo(fCatAt, CAT_W2) + 1
        Loop
    End If
    fCatTurn = False
    last = CatsTo(fCatAt, IIf(paged, CAT_W2, CAT_W))
    room = CAT_W
    y = ShY(Ix("fc01"))
    For c = 1 To 12
        kc = I2("fc", c)
        kd = I2("fd", c)
        If c >= fCatAt And c <= last Then
            w = CatWide(c)
            If px + w > room Then
                px = 0
                y = y + 31
                If paged Then room = CAT_W2
            End If
            Place kc, x + 4 + px, y, w, 27
            Say kc, CatName(c)
            Pill kc, (c = sel), CatRgb(c)
            Place kd, x + 14 + px, y + 10, 7, 7
            Paint kd, CatRgb(c), 0
            px = px + w + 5
        Else
            Hide kc
            Hide kd
        End If
    Next c
    ShowIf Ix("fcmore"), paged
End Sub

' A button that is chosen or not
Private Sub Pill(ByVal k As Long, ByVal isOn As Boolean, ByVal c As Long)
    If isOn Then
        Paint k, Mix(c, 0.18), 0
        Edge k, Mix(c, 0.75)
        Bold k, True
    Else
        Paint k, SOFTGREY, 0
        Edge k, SOFTGREY
        Bold k, False
    End If
End Sub

Private Sub ShowIf(ByVal k As Long, ByVal isOn As Boolean)
    If isOn Then
        Show k
    Else
        Hide k
    End If
End Sub

Private Sub ShowPair(ByVal name As String, ByVal isOn As Boolean)
    Dim n As Long
    For n = 1 To 2
        ShowIf Ix(name & n), isOn
        ShowIf Ix(name & n & "i"), isOn
    Next n
End Sub

' The frame that makes a cell look like a round field
Private Sub Field(ByVal name As String, ByVal isOn As Boolean)
    ShowIf Ix(name & "m"), isOn
    ShowIf Ix(name & "r"), isOn
End Sub
