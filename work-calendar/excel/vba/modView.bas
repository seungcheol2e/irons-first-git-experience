Option Explicit
' What the calendar side shows: the line at the top, the month, the week, the list.

Public vTab As Long                      ' 1 month, 2 week, 3 list
Public vDay As Long                      ' the chosen day
Public vMonth As Long                    ' the month in view (its first day)
Public vToday As Long
Public vSpan As Long                     ' days side by side in the week: 1, 5 or 7
Public vAllHours As Boolean              ' the week from 0 to 24
Public vAllRows As Boolean               ' ... with every all-day row
Public vFind As String                   ' the list: words to look for,
Public vCat As String                    ' only this category,
Public vPast As Boolean                  ' with the days before today,
Public vPage As Long                     ' and the first line on this page

Public Const LX As Long = 24             ' left edge of the calendar
Public Const LOW As Long = 800           ' bottom edge of everything
Public Const INK1 As Long = &H1F1D1D     ' colours are written blue, green, red
Public Const INK2 As Long = &H3C3A3A
Public Const MUTED As Long = &H736E6E
Public Const HINT As Long = &H807C7C
Public Const PALE As Long = &HB8B4B4
Public Const DANGER As Long = &H1500D7
Public Const WHITE As Long = &HFFFFFF
Public Const OFFDAY As Long = &HF9F7F7
Public Const SOFTGREY As Long = &HF3F0EF
Public Const LIST_ROWS As Long = 14

Private mChip As Long                    ' chips used so far
Private mCount As Long                   ' items in the month
Private lsKind() As Long                 ' lines of the list: 0 month, 1 item, 2 a day without items
Private lsOcc() As Long
Private lsDay() As Long
Private lsN As Long
Private mPast As Long                    ' items of the list that are not shown because they are over
Public vGoto As Long                     ' the list opens at this day

Public rTitle As String                  ' what stands in one line of a list, see RowTexts
Public rSub As String
Public rTag As String
Public rTagKind As Long                  ' 0 plain, 1 soon or now, 2 late
Public rMain As String
Public rSecond As String
Public rPast As Boolean

Public Function Accent() As Long
    If gAccent = 1 Then Accent = RGB(7, 131, 90) Else Accent = RGB(0, 113, 227)
End Function

Public Function AccentInk() As Long
    If gAccent = 1 Then AccentInk = RGB(4, 120, 87) Else AccentInk = RGB(0, 102, 204)
End Function

Public Function ColorAt(ByVal i As Long) As Long
    ColorAt = CatRgb(CatNo(It(i).cat))
End Function

Public Function NameOf(ByVal i As Long) As String
    NameOf = It(i).title
    If NameOf = "" Then NameOf = Msg("ui.untitled")
End Function

Public Sub Click(ByVal k As Long, ByVal i As Long, ByVal d As Long, ByVal m As Long)
    HitI(k) = i
    HitD(k) = d
    HitM(k) = m
End Sub

' "a", "", "b" -> "a - b" (with the dot between that the whole app uses)
Public Function Joined(ByVal a As String, ByVal b As String) As String
    Joined = a
    If a <> "" And b <> "" Then Joined = Joined & Msg("sep")
    Joined = Joined & b
End Function

' ---- the accent colour ---- on the shapes that never change otherwise
Public Sub PaintAccent()
    Dim k As Long
    For k = 1 To ShN
        Select Case ShRole(k)
        Case "fill": Paint k, Accent(), 0
        Case "ink": Ink k, AccentInk()
        Case "line": Edge k, AccentInk()
        Case "tint"
            Paint k, Mix(Accent(), 0.14), 0
            Edge k, Mix(Accent(), 0.22)
        Case "sel"
            Paint k, Mix(Accent(), 0.1), 0
            Edge k, Mix(Accent(), 0.36)
        Case "note"
            Paint k, Mix(Accent(), 0.1), 0
            Ink k, AccentInk()
        End Select
    Next k
End Sub

' ---- everything on the calendar side ----
Public Sub PaintPane()
    Dim top As Double
    top = 122
    If PaintBanner() Then top = 164
    If vTab <> 1 Then HideGroup "month"
    If vTab <> 2 Then HideGroup "week"
    If vTab <> 3 Then HideGroup "list"
    mChip = 0
    Select Case vTab
    Case 1: PaintMonth top
    Case 2: PaintWeek top
    Case Else: PaintList top
    End Select
    HideChips
    PaintHead
End Sub

Private Function PaintBanner() As Boolean
    Dim s As String
    If gSample Then
        s = Msg("ui.sample")
    ElseIf CannotSave() Then
        s = Msg("ui.readonly")
    ElseIf CopyDay() > 0 Then
        s = Msg("ui.iscopy", MdText(CopyDay()))
    ElseIf gBad > 0 Then
        s = Msg("ui.bad", CStr(gBad))
    End If
    If s = "" Then
        HideGroup "banner"
        Exit Function
    End If
    PaintBanner = True
    PlaceAt Ix("nbar"), 120
    Paint Ix("nbar"), Mix(Accent(), 0.1), 0
    Say Ix("nbar"), s
    PlaceAt Ix("nbtn"), 124
    If gSample Then
        Say Ix("nbtn"), Msg("ui.clear")
    ElseIf CannotSave() Or CopyDay() > 0 Then
        Hide Ix("nbtn")
    Else
        Say Ix("nbtn"), Msg("ui.look")
    End If
End Function

Private Sub PaintHead()
    Dim i As Long, k As Long, n As Long, s As String, d As Long
    For i = 1 To 3
        k = Ix("tab" & i)
        If i = vTab Then
            Ink k, AccentInk()
            Edge Ix("tabi" & i), AccentInk()
            Place Ix("tabon"), PinX(k), ShY(k), ShW(k), ShH(k)
        Else
            Ink k, INK2
            Edge Ix("tabi" & i), INK2
        End If
    Next i
    d = vMonth
    If vTab = 2 Then
        n = SpanStart()
        If vSpan = 1 Then
            s = Joined(Msg("ui.dayname", CStr(Day(vDay)), DowText(DowOf(vDay))), AwayText(vDay, vToday))
            d = vDay
        Else
            s = MdText(n) & Msg("dash") & MdText(n + vSpan - 1)
            d = n + 3
        End If
        s = Joined(s, Msg("ui.week", CStr(WeekNo(d))))
    ElseIf vMonth = MonthStart(vToday) Then
        s = Msg("ui.todayis", CStr(Day(vToday)), DowText(DowOf(vToday)))
        s = Joined(s, Msg("ui.week", CStr(WeekNo(vToday))))
        s = Joined(s, Msg("ui.count", CStr(mCount)))
    Else
        s = Msg("ui.count", CStr(mCount))
    End If
    Say Ix("title"), Msg("ui.ym", CStr(Year(d)), CStr(Month(d)))
    Say Ix("sub"), s
End Sub

' Items (not to-dos) that touch the month
Private Sub CountMonth()
    Dim k As Long, last As Long
    last = vMonth + DaysIn(Year(vMonth), Month(vMonth)) - 1
    mCount = 0
    For k = 1 To OcN
        If Not Oc(k).todo And Oc(k).s <= last And Oc(k).e >= vMonth Then mCount = mCount + 1
    Next k
End Sub

' ---- chips ---- one line for an item: a tinted bar, or a dot with title and time, or a ring for a to-do
Private Sub Chip(ByVal o As Long, ByVal x As Double, ByVal y As Double, ByVal w As Double)
    Dim kb As Long, kd As Long, kt As Long, i As Long, c As Long, room As Double, timed As Boolean
    mChip = mChip + 1
    kb = I3("cb", mChip)
    kd = I3("cd", mChip)
    kt = I3("ct", mChip)
    i = Oc(o).i
    c = ColorAt(i)
    timed = (Not Oc(o).bar And Not Oc(o).allDay And w > 100)
    Place kb, x, y, w, 20
    If Oc(o).bar Then
        Paint kb, Mix(c, 0.17), 0
    Else
        Paint kb, WHITE, 1
    End If
    room = w - 22
    If timed Then room = room - 34
    Say kb, Fit(NameOf(i), room, 9, Oc(o).bar)
    Bold kb, Oc(o).bar
    Strike kb, Oc(o).done
    If Oc(o).done Then
        Ink kb, HINT
    Else
        Ink kb, INK1
    End If
    If Oc(o).todo Then
        Place kd, x + 6, y + 5.5, 9, 9
        If Oc(o).done Then
            Paint kd, Mix(c, 0.6), 0
        Else
            Paint kd, WHITE, 0
        End If
        If Oc(o).done Then
            Edge kd, Mix(c, 0.6)
        Else
            Edge kd, c
        End If
    Else
        Place kd, x + 7, y + 6.5, 7, 7
        Paint kd, c, 0
        Edge kd, c
    End If
    Click kb, i, Oc(o).s, 0
    Click kd, i, Oc(o).s, 0
    If timed Then
        Place kt, x + w - 37, y, 34, 20
        Say kt, HM(Oc(o).sm)
        Click kt, i, Oc(o).s, 0
    Else
        Hide kt
    End If
End Sub

Private Sub HideChips()
    Dim n As Long, k As Long
    For n = mChip + 1 To 140
        k = I3("cb", n)
        If Not IsShown(k) Then Exit For
        Hide k
        Hide I3("cd", n)
        Hide I3("ct", n)
    Next n
End Sub

' ---- month ----
Private Sub PaintMonth(ByVal cy As Double)
    Dim first As Long, weeks As Long, w As Long, d As Long, n As Long, k As Long, j As Long, most As Long, hol As Long, more As Long, c As Long
    Dim gx As Double, cw As Double, gy As Double, wh As Double, x As Double, y As Double, wide As Double, name As String
    Dim over(0 To 6) As Boolean, hidden(0 To 6) As Long, out As Boolean, seen As Boolean
    first = WeekStart(vMonth, gFirst)
    weeks = (vMonth + DaysIn(Year(vMonth), Month(vMonth)) - first + 6) \ 7
    Unfold first, first + weeks * 7 - 1, 0
    CountMonth
    gx = LX + 5
    If gWeekNo Then gx = LX + 34
    cw = (LX + gW - 5 - gx) / 7
    gy = cy + 36
    wh = (LOW - 4 - gy) / weeks
    most = Int((wh - 33) / 22)
    Place Ix("card"), LX, cy, gW, LOW - cy
    Corner Ix("card"), 22
    For d = 0 To 6
        k = Ix("mn" & (d + 1))
        n = (gFirst + d) Mod 7
        Place k, gx + d * cw + 10, cy + 4, 60, 32
        Say k, DowText(n)
        If n = 0 Then
            Ink k, DANGER
        Else
            Ink k, MUTED
        End If
    Next d
    For w = 0 To 5
        If w < weeks Then
            y = gy + w * wh
            Place Ix("mr" & (w + 1)), LX, y, gW, 1
            If gWeekNo Then
                Place Ix("mw" & (w + 1)), LX + 3, y + 5, 31, 24
                n = first + w * 7
                If gFirst = 0 Then n = n + 1
                Say Ix("mw" & (w + 1)), CStr(WeekNo(n))
            Else
                Hide Ix("mw" & (w + 1))
            End If
            For d = 0 To 6
                n = first + w * 7 + d
                x = gx + d * cw
                k = I2("md", w * 7 + d + 1)
                Place k, x + 2, y + 3, cw - 4, wh - 5
                Say k, CStr(Day(n))
                Click k, 0, n, 0
                out = (n < vMonth Or Month(n) <> Month(vMonth))
                c = INK1
                If DowOf(n) = 6 Then c = MUTED
                If IsRed(n) Then c = DANGER
                If out Then c = Mix(c, 0.42)
                If n = vToday Then
                    c = WHITE
                    wide = WidthOf(CStr(Day(n)), 10.5, True)
                    Place Ix("mtod"), x + 10 + wide / 2 - 13.5, y + 4, 27, 27
                    seen = True
                End If
                Ink k, c
                If n = vDay Then
                    Place Ix("msel"), x + 2, y + 3, cw - 4, wh - 5
                    more = 1
                End If
                name = HolidayOf(n)
                If name <> "" And hol < 14 Then
                    hol = hol + 1
                    k = I2("mh", hol)
                    Place k, x + 36, y + 6.5, cw - 40, 22
                    Say k, Fit(name, cw - 40, 8.25, True)
                    If out Then
                        Ink k, Mix(DANGER, 0.42)
                    Else
                        Ink k, DANGER
                    End If
                    Click k, 0, n, 0
                End If
            Next d
            ' the items of this week; what does not fit is counted in the last line of the day
            LanesFor first + w * 7, 7, 0
            For d = 0 To 6
                over(d) = False
                hidden(d) = 0
            Next d
            For j = 1 To LaN
                If La(j).lane >= most Then
                    For d = La(j).a To La(j).b
                        over(d) = True
                    Next d
                End If
            Next j
            For j = 1 To LaN
                out = (La(j).lane >= most)
                If La(j).lane = most - 1 Then
                    For d = La(j).a To La(j).b
                        If over(d) Then out = True
                    Next d
                End If
                If out Then
                    For d = La(j).a To La(j).b
                        hidden(d) = hidden(d) + 1
                    Next d
                Else
                    x = gx + La(j).a * cw
                    wide = (La(j).b - La(j).a + 1) * cw
                    If La(j).head Then x = x + 5
                    If La(j).head Then wide = wide - 5
                    If La(j).tail Then wide = wide - 5
                    Chip La(j).o, x, y + 32 + La(j).lane * 22, wide
                End If
            Next j
            For d = 0 To 6
                k = I2("mp", w * 7 + d + 1)
                If hidden(d) > 0 Then
                    Place k, gx + d * cw + 5, y + 32 + (most - 1) * 22, cw - 10, 20
                    Say k, "+" & hidden(d)
                    Click k, 0, first + w * 7 + d, 0
                Else
                    Hide k
                End If
            Next d
        Else
            Hide Ix("mr" & (w + 1))
            Hide Ix("mw" & (w + 1))
            For d = 1 To 7
                Hide I2("md", w * 7 + d)
                Hide I2("mp", w * 7 + d)
            Next d
        End If
    Next w
    If Not seen Then Hide Ix("mtod")
    If more = 0 Then Hide Ix("msel")
    For k = hol + 1 To 14
        Hide I2("mh", k)
    Next k
End Sub

' ---- week ----
Public Function SpanStart() As Long
    Select Case vSpan
    Case 1: SpanStart = vDay
    Case 5: SpanStart = WeekStart(vDay, 1)
    Case Else: SpanStart = WeekStart(vDay, gFirst)
    End Select
End Function

Private Sub PaintWeek(ByVal cy As Double)
    Dim day1 As Long, n As Long, d As Long, k As Long, j As Long, a As Long, b As Long, rows As Long, most As Long, hidden As Long, stp As Long, t As Long, used As Long
    Dim top As Double, gx As Double, cw As Double, hh As Double, x As Double, y As Double, wide As Double, open1 As Boolean, any1 As Boolean, yNow As Double
    PaintSpan cy
    cy = cy + 46
    day1 = SpanStart()
    n = vSpan
    Place Ix("card"), LX, cy, gW, LOW - cy
    Corner Ix("card"), 22
    gx = LX + 52
    cw = (gW - 56) / n
    PaintDays cy, day1
    Unfold day1, day1 + n - 1, 0
    ' the hours: around the working time, and as far as the items go
    a = ((gWork1 - 60) \ 60) * 60
    b = ((gWork2 + 120 + 59) \ 60) * 60
    For d = 0 To n - 1
        ColumnsFor day1 + d
        For j = 1 To SegN
            a = MinL(a, (Seg(j).a \ 60) * 60)
            b = MaxL(b, ((Seg(j).b + 59) \ 60) * 60)
        Next j
    Next d
    PaintHours cy - 46, (a <= 0 And b >= 1440)
    If vAllHours Then
        a = 0
        b = 1440
    End If
    a = MaxL(a, 0)
    b = MinL(b, 1440)
    ' rows for whole days and to-dos
    top = cy + 70
    LanesFor day1, n, 1
    rows = 0
    For j = 1 To LaN
        rows = MaxL(rows, La(j).lane + 1)
    Next j
    most = rows
    If rows > 3 And Not vAllRows Then most = 2
    If most > 8 Then most = 8
    For j = 1 To LaN
        If La(j).lane < most Then
            x = gx + La(j).a * cw
            wide = (La(j).b - La(j).a + 1) * cw
            If La(j).head Then x = x + 3
            If La(j).head Then wide = wide - 3
            If La(j).tail Then wide = wide - 3
            Chip La(j).o, x, top + 3 + La(j).lane * 22, wide
        Else
            hidden = hidden + 1
        End If
    Next j
    Place Ix("whead"), LX, top, gW, 1
    k = Ix("wmore")
    If rows > 0 Then
        Place Ix("wall"), LX + 6, top + 3, 42, 20
        Show Ix("wall")
        y = top + 5 + most * 22
        If hidden > 0 Or (vAllRows And rows > 3) Then
            Place k, gx + 6, y - 2, 160, 20
            If hidden > 0 Then
                Say k, Msg("ui.more", CStr(hidden))
            Else
                Say k, Msg("ui.less")
            End If
            y = y + 20
        Else
            Hide k
        End If
    Else
        Hide Ix("wall")
        Hide k
        y = top
    End If
    top = y
    Place Ix("wline"), LX, top, gW, 1
    ' the timetable: one shape for each hour of each day, so that every place can be clicked
    hh = (LOW - 6 - top) / ((b - a) / 60)
    used = 0
    For t = a To b - 1 Step 60
        y = top + (t - a) / 60 * hh
        For d = 0 To n - 1
            used = used + 1
            k = I3("ws", used)
            Place k, gx + d * cw, y, cw, hh
            open1 = (t + 60 > gWork1 And t < gWork2 And Not IsOff(day1 + d))
            If open1 Then
                Paint k, WHITE, 0
            Else
                Paint k, OFFDAY, 0
            End If
            Click k, 0, day1 + d, t
        Next d
    Next t
    For k = used + 1 To 168
        Hide I3("ws", k)
    Next k
    stp = 60
    If hh < 26 Then stp = 120
    any1 = (vToday >= day1 And vToday < day1 + n And NowMin() >= a And NowMin() <= b)
    yNow = top + (NowMin() - a) / 60 * hh
    used = 0
    For t = a + stp To b - 1 Step stp
        y = top + (t - a) / 60 * hh
        If Not (any1 And Abs(y - yNow) < 15) Then              ' (the time of now stands there)
            used = used + 1
            Place I2("wl", used), LX + 2, y - 8, 44, 16
            Say I2("wl", used), HM(t)
        End If
    Next t
    For k = used + 1 To 25
        Hide I2("wl", k)
    Next k
    ' the items
    used = 0
    For d = 0 To n - 1
        ColumnsFor day1 + d
        For j = 1 To SegN
            If used < 42 Then
                used = used + 1
                Block used, j, gx + d * cw, cw, top + (Seg(j).a - a) / 60 * hh, (Seg(j).b - Seg(j).a) / 60 * hh
            End If
        Next j
    Next d
    For k = used + 1 To 42
        Hide I2("wb", k)
        Hide I2("wc", k)
        Hide I2("wt", k)
    Next k
    ' now
    If any1 Then
        x = gx + (vToday - day1) * cw
        Place Ix("wnow"), x, yNow - 1, cw - 6, 2
        Place Ix("wdot"), x - 4.5, yNow - 4.5, 9, 9
        Place Ix("wtime"), LX + 6, yNow - 8.5, 42, 17
        Say Ix("wtime"), HM(NowMin())
    Else
        Hide Ix("wnow")
        Hide Ix("wdot")
        Hide Ix("wtime")
    End If
End Sub

' One day, five days, seven days; what the weekend hides
Private Sub PaintSpan(ByVal y As Double)
    Dim i As Long, k As Long, off As Long, d As Long
    Place Ix("spanp"), LX, y, 260, 38
    For i = 1 To 3
        Place Ix("span" & i), LX + 3 + (i - 1) * 85, y + 3, 84, 32
    Next i
    i = 3
    If vSpan = 1 Then i = 1
    If vSpan = 5 Then i = 2
    Place Ix("spanon"), LX + 3 + (i - 1) * 85, y + 3, 84, 32
    k = Ix("wend")
    If vSpan = 5 Then
        d = SpanStart()
        Unfold d + 5, d + 6, 0
        off = OcN
    End If
    If off > 0 Then
        Place k, LX + 396, y + 3, 170, 32
        Say k, Msg("ui.weekend", CStr(off))
    Else
        Hide k
    End If
End Sub

' The whole day or only the working hours. Nothing to choose when the items take the whole day anyway
Private Sub PaintHours(ByVal y As Double, ByVal whole As Boolean)
    Dim k As Long
    k = Ix("wfull")
    If whole Then
        Hide k
    Else
        Place k, LX + 272, y + 3, 116, 32
        If vAllHours Then
            Say k, Msg("ui.workhours")
        Else
            Say k, Msg("ui.allhours")
        End If
    End If
End Sub

' The names of the days. With one day in view the whole week stands there, to step from day to day
Private Sub PaintDays(ByVal cy As Double, ByVal day1 As Long)
    Dim d As Long, n As Long, k As Long, c As Long, cols As Long, x As Double, cw As Double, seen As Boolean, sel As Boolean, name As String, busy As Boolean, j As Long
    cols = vSpan
    n = day1
    If vSpan = 1 Then
        cols = 7
        n = WeekStart(vDay, gFirst)
        Unfold n, n + 6, 0
    End If
    cw = (gW - 56) / cols
    For d = 0 To 6
        If d < cols Then
            x = LX + 52 + d * cw
            c = INK1
            If DowOf(n + d) = 6 Then c = MUTED
            If IsRed(n + d) Then c = DANGER
            k = Ix("wn" & (d + 1))
            Place k, x, cy + 5, cw, 16
            Say k, DowText(DowOf(n + d))
            If c = DANGER Then
                Ink k, c
            Else
                Ink k, MUTED
            End If
            k = Ix("wd" & (d + 1))
            Place k, x, cy + 23, cw, 30
            Say k, CStr(Day(n + d))
            Click k, 0, n + d, 0
            If n + d = vToday Then
                Place Ix("wtod"), x + cw / 2 - 15, cy + 23, 30, 30
                seen = True
                c = WHITE
            End If
            If n + d = vDay Then
                Place Ix("wsel"), x + cw / 2 - 17.5, cy + 20.5, 35, 35
                sel = True
            End If
            Ink k, c
            k = Ix("wh" & (d + 1))
            name = HolidayOf(n + d)
            If vSpan = 1 And name = "" Then
                busy = False
                For j = 1 To OcN
                    If OnDay(j, n + d) Then busy = True
                Next j
                If busy Then name = ChrW(8226)
            End If
            If name <> "" Then
                Place k, x + 2, cy + 54, cw - 4, 15
                Say k, Fit(name, cw - 4, 7.5, True)
                If name = ChrW(8226) Then
                    Ink k, AccentInk()
                Else
                    Ink k, DANGER
                End If
            Else
                Hide k
            End If
        Else
            Hide Ix("wn" & (d + 1))
            Hide Ix("wd" & (d + 1))
            Hide Ix("wh" & (d + 1))
        End If
    Next d
    If Not seen Then Hide Ix("wtod")
    If Not sel Then Hide Ix("wsel")
End Sub

' One item in the timetable: n = which shapes to use, s = Seg
Private Sub Block(ByVal n As Long, ByVal s As Long, ByVal x As Double, ByVal cw As Double, ByVal y As Double, ByVal h As Double)
    Dim kb As Long, kc As Long, kt As Long, i As Long, o As Long, c As Long, w As Double, room As Double, lines As Long, title As String, t As String, past As Boolean, tall As Double
    o = Seg(s).o
    i = Oc(o).i
    c = ColorAt(i)
    kb = I2("wb", n)
    kc = I2("wc", n)
    kt = I2("wt", n)
    past = (CDbl(Oc(o).e) * 1440 + Oc(o).em <= CDbl(vToday) * 1440 + NowMin())
    If h < 22 Then h = 22
    x = x + Seg(s).col / Seg(s).cols * cw + 2
    w = Seg(s).wide / Seg(s).cols * cw - 5
    y = y + 1
    h = h - 2
    Place kb, x, y, w, h
    Corner kb, MinD(8, h / 3)
    Place kc, x + 4, y + 4, 3, h - 8
    If past Then
        Paint kb, Mix(c, 0.1), 0
        Edge kb, Mix(c, 0.2)
        Paint kc, Mix(c, 0.5), 0
        Ink kb, MUTED
    Else
        Paint kb, Mix(c, 0.17), 0
        Edge kb, Mix(c, 0.32)
        Paint kc, c, 0
        Ink kb, INK1
    End If
    room = w - 15
    t = HM(Oc(o).sm)
    If h < 38 Then                       ' one line: the title, and the time when there is room for it
        TopGap kb, (h - 16) / 2
        If room > 110 Then
            Say kb, Fit(NameOf(i), room - 36, 9, True)
            Place kt, x + w - 40, y, 36, h
            Say kt, t
        Else
            Say kb, Fit(NameOf(i), room, 9, True)
            Hide kt
        End If
    Else
        TopGap kb, 5
        lines = Int((h - 24) / 16)
        If room < 60 Then lines = Int((h - 8) / 16)     ' (narrow: the title matters more than the time)
        If lines > 3 Then lines = 3
        If lines < 1 Then lines = 1
        title = Folded(NameOf(i), room, 9, True, lines)
        Say kb, title
        lines = Len(title) - Len(Replace(title, vbCr, "")) + 1
        t = t & Msg("dash") & HM(Oc(o).em Mod 1440)
        If WidthOf(t, 8, False) > room Then t = HM(Oc(o).sm)
        tall = 16
        If It(i).place <> "" And h > lines * 16 + 42 Then
            t = t & vbCr & Fit(It(i).place, room, 8, False)
            tall = 31
        End If
        If h < lines * 16 + 22 Then
            Hide kt
        Else
            Place kt, x + 11, y + 5 + lines * 16, room, tall
            Say kt, t
        End If
    End If
    Click kb, i, Oc(o).s, 0
    Click kc, i, Oc(o).s, 0
    Click kt, i, Oc(o).s, 0
End Sub

Public Function MinD(ByVal a As Double, ByVal b As Double) As Double
    MinD = a
    If b < a Then MinD = b
End Function

' ---- list ---- three months from the one in view; with words to look for, everything
Private Sub PaintList(ByVal cy As Double)
    Dim x As Double, w As Double, k As Long, c As Long, n As Long, r As Long, y As Double, last As Long, most As Double, name As String
    ' categories to choose from; long names are cut until all of them have room
    most = 200
    Do
        w = 0
        For c = 0 To CatN
            w = w + WidthOf(Fit(QueryName(c), most, 9.5, True), 9.5, True) + 36
        Next c
        most = most - 10
    Loop While w - 6 > gW And most > 20
    most = most + 10
    x = LX
    For c = 0 To 12
        k = I2("lq", c)
        If c <= CatN Then
            name = Fit(QueryName(c), most, 9.5, True)
            w = WidthOf(name, 9.5, True) + 30
            Place k, x, cy, w, 32
            Say k, name
            If (c = 0 And vCat = "") Or (c > 0 And CatIdOf(c) = vCat) Then
                Paint k, Mix(Accent(), 0.14), 0
                Edge k, Mix(Accent(), 0.4)
                Ink k, AccentInk()
            Else
                Paint k, WHITE, 0
                Edge k, RGB(227, 229, 235)
                Ink k, INK1
            End If
            Click k, 0, 0, c
            x = x + w + 6
        Else
            Hide k
        End If
    Next c
    cy = cy + 40
    Place Ix("card"), LX, cy, gW, LOW - cy
    Corner Ix("card"), 22
    MakeList
    If vPage > lsN - 1 Then vPage = MaxL(lsN - 1, 0)
    n = Int((LOW - 48 - cy) / 42)
    If n > LIST_ROWS Then n = LIST_ROWS
    y = cy + 4
    For r = 1 To LIST_ROWS
        If r <= n And vPage + r <= lsN Then
            ListRow r, vPage + r, y
            last = vPage + r
        Else
            HideRow r
        End If
        y = y + 42
    Next r
    If lsN = 0 Then
        Place Ix("lnone"), LX, cy + 120, gW, 40
        If vFind <> "" Then
            Say Ix("lnone"), Msg("ui.notfound", vFind)
        Else
            Say Ix("lnone"), Msg("ui.nolist")
        End If
    Else
        Hide Ix("lnone")
    End If
    y = LOW - 40
    k = Ix("lmore")
    If last < lsN Then
        Place k, LX + gW / 2 + 4, y, 170, 32
        Say k, Msg("ui.next")
        Click k, 0, 0, last
    Else
        Hide k
    End If
    k = Ix("lless")
    If vPage > 0 Then
        Place k, LX + gW / 2 - 174, y, 170, 32
        Say k, Msg("ui.prev")
        Click k, 0, 0, MaxL(vPage - n, 0)
    ElseIf mPast > 0 Then
        Place k, LX + gW / 2 - 174, y, 170, 32
        Say k, Msg("ui.past", CStr(mPast))
        Click k, 0, 0, -1
    Else
        Hide k
    End If
End Sub

Private Function QueryName(ByVal c As Long) As String
    If c = 0 Then QueryName = Msg("ui.all") Else QueryName = CatName(c)
End Function

' (And and Or always look at both sides, so 0 has to be harmless)
Private Function CatIdOf(ByVal c As Long) As String
    If c > 0 Then CatIdOf = CatId(c)
End Function

' What the list shows -> lsKind, lsOcc, lsDay
Private Sub MakeList()
    Dim lo As Long, hi As Long, k As Long, n As Long, i As Long, j As Long, d As Long, mon As Long, looking As Boolean, today1 As Boolean
    Dim fits() As Long, lastOf() As Long, soon() As Long, pick() As Long, a() As Double, b() As Double, ord() As Long
    looking = (vFind <> "")
    lo = vMonth
    hi = AddMonths(vMonth, 3) - 1
    If looking Then
        lo = vToday - 1100
        hi = vToday + 740
    End If
    Unfold lo, hi, 0
    CountMonth
    ReDim fits(0 To ItN + 1)
    ReDim lastOf(0 To ItN + 1)
    ReDim soon(0 To ItN + 1)
    ReDim pick(1 To OcN + 1)
    ReDim a(1 To OcN + 1)
    ReDim b(1 To OcN + 1)
    For i = 1 To ItN
        If Matches(i) Then fits(i) = 1
    Next i
    If looking Then                      ' of a repeat only the last one behind us and the next two
        For k = 1 To OcN
            i = Oc(k).i
            If It(i).rep > 0 And Oc(k).s < vToday Then
                If lastOf(i) = 0 Then
                    lastOf(i) = k
                ElseIf Oc(k).s > Oc(lastOf(i)).s Then
                    lastOf(i) = k
                End If
            End If
        Next k
    End If
    For k = 1 To OcN
        i = Oc(k).i
        If fits(i) = 1 Then
            n = n + 1
            pick(n) = k
            a(n) = MaxL(Oc(k).s, lo)
            b(n) = k
        End If
    Next k
    SortIndex a, b, ord, n
    ReDim lsKind(1 To n * 2 + 10)
    ReDim lsOcc(1 To n * 2 + 10)
    ReDim lsDay(1 To n * 2 + 10)
    lsN = 0
    mPast = 0
    today1 = (Not looking And vToday >= lo And vToday <= hi)          ' today stands in the list even when it is free
    mon = 0
    For j = 1 To n + 1
        If j <= n Then d = CLng(a(ord(j))) Else d = 999999
        If today1 And d >= vToday Then
            today1 = False
            If d > vToday Then
                AddMonth vToday, mon
                AddLine 2, 0, vToday
            End If
        End If
        If j <= n Then
            k = pick(ord(j))
            i = Oc(k).i
            If looking And It(i).rep > 0 Then
                If Oc(k).s < vToday Then
                    If lastOf(i) <> k Then k = 0
                Else
                    soon(i) = soon(i) + 1
                    If soon(i) > 2 Then k = 0
                End If
            End If
            If k > 0 And Not looking And Not vPast And d < vToday And vMonth = MonthStart(vToday) Then
                mPast = mPast + 1
                k = 0
            End If
            If k > 0 Then
                AddMonth d, mon
                AddLine 1, k, d
            End If
        End If
    Next j
    If lsN = 2 And vCat <> "" Then       ' only the empty today is left: say so instead
        If lsKind(2) = 2 Then lsN = 0
    End If
    If vGoto > 0 Then
        vPage = 0
        For j = lsN To 1 Step -1
            If lsDay(j) >= vGoto Then vPage = j - 1
        Next j
        vGoto = 0
    End If
End Sub

Private Sub AddMonth(ByVal d As Long, ByRef mon As Long)
    If MonthStart(d) = mon Then Exit Sub
    mon = MonthStart(d)
    AddLine 0, 0, d
End Sub

Private Sub AddLine(ByVal kind As Long, ByVal k As Long, ByVal d As Long)
    lsN = lsN + 1
    If lsN > UBound(lsKind) Then
        ReDim Preserve lsKind(1 To lsN * 2)
        ReDim Preserve lsOcc(1 To lsN * 2)
        ReDim Preserve lsDay(1 To lsN * 2)
    End If
    lsKind(lsN) = kind
    lsOcc(lsN) = k
    lsDay(lsN) = d
End Sub

' Does the item have the chosen category and all the words?
Private Function Matches(ByVal i As Long) As Boolean
    Dim s As String, v As Variant, k As Long
    If vCat <> "" And CatId(CatNo(It(i).cat)) <> vCat Then Exit Function
    If vFind <> "" Then
        s = LCase$(It(i).title & " " & It(i).place & " " & It(i).memo & " " & CatName(CatNo(It(i).cat)))
        v = Split(LCase$(OneLine(vFind, 200)), " ")
        For k = 0 To UBound(v)
            If InStr(s, v(k)) = 0 Then Exit Function
        Next k
    End If
    Matches = True
End Function

Private Sub ListRow(ByVal r As Long, ByVal j As Long, ByVal y As Double)
    Dim k As Long, i As Long, d As Long, c As Long, x As Double, room As Double, right1 As Double, w As Double, first As Boolean
    d = lsDay(j)
    first = (r = 1)
    If Not first Then first = (lsDay(j - 1) <> d Or lsKind(j - 1) = 0)
    right1 = LX + gW - 22
    ' the line above
    k = I2("lr", r)
    If r = 1 Then
        Hide k
    ElseIf lsKind(j - 1) = 0 Then
        Hide k
    ElseIf first Then
        Place k, LX + 20, y, gW - 40, 1
    Else
        Place k, LX + 98, y, gW - 118, 1
    End If
    If lsKind(j) = 0 Then
        HideParts r
        k = I2("lt", r)
        Place k, LX + 24, y + 9, 300, 26
        Say k, Msg("ui.ym", CStr(Year(d)), CStr(Month(d)))
        Ink k, MUTED
        Strike k, False
        Click k, 0, d, 0
        Exit Sub
    End If
    ' the day
    k = I2("lo", r)
    If first Then
        c = INK1
        If DowOf(d) = 6 Then c = MUTED
        If IsRed(d) Then c = DANGER
        Place k, LX + 22, y + 6, 30, 30
        Say k, CStr(Day(d))
        If d = vToday Then
            Paint k, Accent(), 0
            Ink k, WHITE
        Else
            Paint k, WHITE, 1
            Ink k, c
        End If
        Click k, 0, d, 0
        k = I2("lw", r)
        Place k, LX + 58, y + 11, 26, 20
        Say k, DowText(DowOf(d))
        If c = DANGER Then
            Ink k, DANGER
        Else
            Ink k, HINT
        End If
        Click k, 0, d, 0
    Else
        Hide k
        Hide I2("lw", r)
    End If
    x = LX + 116
    If lsKind(j) = 2 Then
        HideItem r
        k = I2("lt", r)
        Place k, LX + 100, y + 11, 500, 20
        If HolidayOf(d) <> "" Then
            Say k, HolidayOf(d)
        Else
            Say k, Msg("ui.freetoday")
        End If
        Ink k, HINT
        Strike k, False
        Click k, 0, d, 0
        Exit Sub
    End If
    i = Oc(lsOcc(j)).i
    c = ColorAt(i)
    RowTexts lsOcc(j), d, False
    k = I2("lb", r)
    Place k, LX + 92, y + 1, gW - 100, 40
    Click k, i, Oc(lsOcc(j)).s, 0
    If It(i).todo Then
        Hide I2("lc", r)
        k = I2("lk", r)
        Place k, LX + 91, y + 11, 20, 20
        Ring k, c, Oc(lsOcc(j)).done
    Else
        Hide I2("lk", r)
        k = I2("lc", r)
        Place k, LX + 99, y + 6, 4, 30
        If rPast Then
            Paint k, Mix(c, 0.5), 0
        Else
            Paint k, c, 0
        End If
    End If
    Click k, i, Oc(lsOcc(j)).s, 0
    ' from the right: time, tag
    k = I2("lm", r)
    If rMain <> "" Then
        If rSecond = "" Then
            Place k, right1 - 90, y + 11, 90, 20
        Else
            Place k, right1 - 90, y + 3, 90, 20
        End If
        Say k, rMain
        If rPast Then
            Ink k, MUTED
        Else
            Ink k, INK2
        End If
        Click k, i, Oc(lsOcc(j)).s, 0
    Else
        Hide k
    End If
    k = I2("le", r)
    If rSecond <> "" Then
        Place k, right1 - 90, y + 22, 90, 16
        Say k, rSecond
        Click k, i, Oc(lsOcc(j)).s, 0
    Else
        Hide k
    End If
    room = right1 - 100 - x
    k = I2("lg", r)
    If rTag <> "" Then
        w = WidthOf(rTag, 8.5, True) + 20
        Place k, right1 - 100 - w, y + 10, w, 22
        Tag k
        Click k, i, Oc(lsOcc(j)).s, 0
        room = room - w - 10
    Else
        Hide k
    End If
    Titles I2("lt", r), I2("ls", r), x, y + 3, room, i, Oc(lsOcc(j)).s, Oc(lsOcc(j)).done
End Sub

Private Sub HideParts(ByVal r As Long)
    Hide I2("lo", r)
    Hide I2("lw", r)
    HideItem r
End Sub

Private Sub HideItem(ByVal r As Long)
    Hide I2("lb", r)
    Hide I2("lc", r)
    Hide I2("lk", r)
    Hide I2("ls", r)
    Hide I2("lg", r)
    Hide I2("lm", r)
    Hide I2("le", r)
End Sub

Private Sub HideRow(ByVal r As Long)
    HideParts r
    Hide I2("lr", r)
    Hide I2("lt", r)
End Sub

' ---- one line about an item, for the list and for the cards ---- o = Oc, d = the day it is listed under, due = with the days left
Public Sub RowTexts(ByVal o As Long, ByVal d As Long, ByVal due As Boolean)
    Dim i As Long, at1 As Double, to1 As Double, now1 As Double, wait As Long
    i = Oc(o).i
    rTitle = NameOf(i)
    rSub = CatName(CatNo(It(i).cat))
    If It(i).todo And It(i).t1 >= 0 Then rSub = Joined(rSub, Msg("ui.by", HM(It(i).t1)))
    rSub = Joined(rSub, It(i).place)
    rSub = Joined(rSub, RepeatText(i))
    rTag = ""
    rTagKind = 0
    rMain = ""
    rSecond = ""
    rPast = False
    now1 = CDbl(vToday) * 1440 + NowMin()
    at1 = CDbl(Oc(o).s) * 1440 + Oc(o).sm
    to1 = CDbl(Oc(o).e) * 1440 + Oc(o).em
    If It(i).todo Then
        If due And Not Oc(o).done Then
            rTag = DueText(Oc(o).s, vToday)
            If Oc(o).s < vToday Then rTagKind = 2
            If Oc(o).s = vToday Then rTagKind = 1
        End If
        Exit Sub
    End If
    rPast = (to1 <= now1)
    If Not Oc(o).bar Then
        If at1 <= now1 And to1 > now1 Then
            rTag = Msg("ui.now")
            rTagKind = 1
        ElseIf at1 > now1 And at1 - now1 <= 180 Then
            wait = CLng(at1 - now1)
            rTag = Msg("ui.in", DurText(wait))
            rTagKind = 1
        End If
    End If
    If Oc(o).bar And Oc(o).e > Oc(o).s Then
        If Oc(o).allDay Then rMain = Msg("ui.allday") Else rMain = Month(Oc(o).s) & "." & Day(Oc(o).s) & " " & HM(Oc(o).sm)
        rSecond = Msg("ui.dayof", CStr(d - Oc(o).s + 1), CStr(Oc(o).e - Oc(o).s + 1))
    ElseIf Oc(o).allDay Then
        rMain = Msg("ui.allday")
    Else
        rMain = HM(Oc(o).sm)
        rSecond = HM(It(i).t2)
    End If
End Sub

' Title and the line below it, from RowTexts
Public Sub Titles(ByVal kt As Long, ByVal ks As Long, ByVal x As Double, ByVal y As Double, ByVal room As Double, ByVal i As Long, ByVal onDay1 As Long, ByVal done As Boolean)
    Place kt, x, y, room, 20
    Say kt, Fit(rTitle, room, 10.5, True)
    Strike kt, done
    If done Then
        Ink kt, HINT
    ElseIf rPast Then
        Ink kt, MUTED
    Else
        Ink kt, INK1
    End If
    Click kt, i, onDay1, 0
    Place ks, x, y + 19, room, 16
    Say ks, Fit(rSub, room, 8.5, False)
    Click ks, i, onDay1, 0
End Sub

Public Sub Tag(ByVal k As Long)
    Say k, rTag
    Select Case rTagKind
    Case 1
        Paint k, Mix(Accent(), 0.12), 0
        Ink k, AccentInk()
    Case 2
        Paint k, RGB(251, 230, 232), 0
        Ink k, DANGER
    Case Else
        Paint k, RGB(236, 236, 240), 0
        Ink k, INK2
    End Select
End Sub

' The circle of a to-do: its check mark is white, so it shows only when the circle is filled
Public Sub Ring(ByVal k As Long, ByVal c As Long, ByVal done As Boolean)
    If done Then
        Paint k, c, 0
        Edge k, c
    Else
        Paint k, WHITE, 0
        Edge k, Mix(c, 0.8)
    End If
End Sub
