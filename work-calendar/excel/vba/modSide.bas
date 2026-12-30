Option Explicit
' The column on the right: the card of the chosen day, and the to-dos.

Public vShowDone As Boolean              ' the to-dos that are done, instead of the open ones
Public vTodoPage As Long

Private mOpen() As Long                  ' to-dos to be done, as numbers in Oc
Private mOpenN As Long
Private mDone() As Long
Private mDoneN As Long

Private Const LINE_H As Long = 52

Public Function PanelX() As Double
    PanelX = LX + gW + 20
End Function

Public Sub PaintSide()
    Dim nDay As Long, rowsDay As Long, nTodo As Long, rowsTodo As Long, budget As Long, k As Long, fold As Long, head As Double, y As Double, x As Double
    x = PanelX()
    Show Ix("curtain")
    Unfold vDay, vDay, 0
    For k = 1 To OcN
        If OnDay(k, vDay) Then nDay = nDay + 1
    Next k
    ColumnsFor vDay
    head = 124
    If SegN > 0 Then head = 160
    FindTodos
    If mDoneN = 0 Then vShowDone = False
    If vShowDone Then nTodo = mDoneN Else nTodo = mOpenN
    If mDoneN > 0 Then fold = 34
    ' share the height: at least three to-dos, and as many items of the day as there is room for
    budget = Int((LOW - 70 - head - 78 - 58 - fold) / LINE_H)
    If budget > 8 Then budget = 8
    rowsTodo = MaxL(MinL(nTodo, 3), 1)
    rowsDay = MaxL(MinL(nDay, budget - rowsTodo), 1)
    rowsTodo = MaxL(MinL(nTodo, budget - rowsDay), 1)
    ' --- the day card ends at y ---
    y = 70 + head + rowsDay * LINE_H + 78
    If nDay > rowsDay Then y = y + 18
    PaintTodos x, y + 14, nTodo, rowsTodo
    Unfold vDay, vDay, 0
    PaintDay x, head, nDay, rowsDay, y
End Sub

' ---- the day ----
Private Sub PaintDay(ByVal x As Double, ByVal head As Double, ByVal n As Long, ByVal rows As Long, ByVal bottom1 As Double)
    Dim k As Long, r As Long, y As Double, s As String, events As Long, mins As Long, name As String, w As Double
    Place Ix("ycard"), x, 70, 372, bottom1 - 70
    Place Ix("ywash"), x, 70, 372, bottom1 - 70
    Place Ix("yglass"), x + 14, 84, 344, bottom1 - 98
    Corner Ix("ycard"), 26
    Corner Ix("ywash"), 26
    Corner Ix("yglass"), 18
    For k = 1 To OcN
        If OnDay(k, vDay) And Not Oc(k).todo Then events = events + 1
    Next k
    mins = Booked(vDay)
    If events > 0 Then s = Msg("ui.count", CStr(events))
    If n > events Then s = Joined(s, Msg("ui.todos", CStr(n - events)))
    If mins > 0 Then s = Joined(s, DurText(mins))
    PlaceAt Ix("yday"), 100
    Say Ix("yday"), AwayText(vDay, vToday)
    PlaceAt Ix("ysum"), 100
    Say Ix("ysum"), s
    PlaceAt Ix("ybig"), 118
    s = Month(vDay) & "." & Day(vDay)
    Say Ix("ybig"), s
    w = x + 20 + Len(s) * 35             ' (the numbers are 43 points high)
    name = HolidayOf(vDay)
    s = Msg("u.dow", DowText(DowOf(vDay)))
    Place Ix("ydow"), w, 132, x + 342 - w, 20
    Say Ix("ydow"), Fit(Joined(s, name), x + 342 - w, 10.5, True)
    If IsRed(vDay) Then
        Ink Ix("ydow"), DANGER
    Else
        Ink Ix("ydow"), INK1
    End If
    Place Ix("ywk"), w, 152, x + 342 - w, 18
    Say Ix("ywk"), Year(vDay) & Msg("sep") & Msg("ui.week", CStr(WeekNo(vDay)))
    PaintRibbon x
    r = 0
    y = 70 + head
    For k = 1 To OcN
        If OnDay(k, vDay) And r < rows Then
            r = r + 1
            DayRow r, k, x, y
            y = y + LINE_H
        End If
    Next k
    If n = 0 Then
        Place Ix("ynone"), x + 32, y + 6, 308, 40
        If IsOff(vDay) Then s = Msg("ui.restday") Else s = Msg("ui.freeday")
        Say Ix("ynone"), s
        y = y + LINE_H
    Else
        Hide Ix("ynone")
    End If
    For k = r + 1 To 8
        HideDayRow k
    Next k
    k = Ix("ymore")
    If n > rows Then
        Place k, x + 32, y, 308, 18
        Say k, Msg("ui.moreitems", CStr(n - rows))
    Else
        Hide k
    End If
    Place Ix("yadd"), x + 32, bottom1 - 70, 308, 42
End Sub

' How the day fills up: the working hours, wider when something lies outside
Private Sub PaintRibbon(ByVal x As Double)
    Dim a As Long, b As Long, j As Long, k As Long, t As Long, stp As Long, used As Long, w As Double
    If SegN = 0 Then
        Hide Ix("ytrack")
        Hide Ix("ynow")
        For k = 1 To 12
            Hide I2("yb", k)
        Next k
        For k = 1 To 5
            Hide Ix("yh" & k)
        Next k
        Exit Sub
    End If
    a = gWork1
    b = gWork2
    For j = 1 To SegN
        a = MinL(a, Seg(j).a)
        b = MaxL(b, Seg(j).b)
    Next j
    a = (a \ 60) * 60
    b = ((b + 59) \ 60) * 60
    w = 308 / (b - a)
    PlaceAt Ix("ytrack"), 194
    For j = 1 To 12
        k = I2("yb", j)
        If j <= SegN Then
            Place k, x + 32 + (Seg(j).a - a) * w, 194, (Seg(j).b - Seg(j).a) * w, 12
            Paint k, ColorAt(Oc(Seg(j).o).i), 0
        Else
            Hide k
        End If
    Next j
    stp = 180
    If b - a > 720 Then stp = 240
    For t = a To b - 1 Step stp
        If (t = a Or b - t >= stp \ 2) And used < 4 Then
            used = used + 1
            Place Ix("yh" & used), x + 32 + (t - a) * w - 20, 208, 40, 16
            Say Ix("yh" & used), CStr(t \ 60)
        End If
    Next t
    used = used + 1
    Place Ix("yh" & used), x + 320, 208, 40, 16
    Say Ix("yh" & used), CStr(b \ 60)
    For k = used + 1 To 5
        Hide Ix("yh" & k)
    Next k
    t = NowMin()
    If vDay = vToday And t > a And t < b Then
        Place Ix("ynow"), x + 32 + (t - a) * w - 1, 191, 2, 18
    Else
        Hide Ix("ynow")
    End If
End Sub

Private Sub DayRow(ByVal r As Long, ByVal o As Long, ByVal x As Double, ByVal y As Double)
    Dim k As Long, i As Long, c As Long, d As Long, left1 As Double, right1 As Double, w As Double
    i = Oc(o).i
    d = Oc(o).s
    c = ColorAt(i)
    RowTexts o, vDay, False
    k = Ix("yl" & r)
    If r > 1 Then
        Place k, x + 46, y, 294, 1
    Else
        Hide k
    End If
    k = Ix("yr" & r)
    Place k, x + 24, y + 1, 324, 50
    Click k, i, d, 0
    If It(i).todo Then
        Hide Ix("yc" & r)
        k = Ix("yo" & r)
        Place k, x + 31, y + 14, 21, 21
        Ring k, c, Oc(o).done
        left1 = x + 62
    Else
        Hide Ix("yo" & r)
        k = Ix("yc" & r)
        Place k, x + 32, y + 9, 4, 32
        If rPast Then
            Paint k, Mix(c, 0.5), 0
        Else
            Paint k, c, 0
        End If
        left1 = x + 46
    End If
    Click k, i, d, 0
    right1 = x + 340
    k = Ix("ym" & r)
    If rMain <> "" Then
        w = MaxD(WidthOf(rMain, 10, False), WidthOf(rSecond, 8.5, False)) + 6
        If rSecond = "" Then
            Place k, right1 - 80, y + 14, 80, 20
        Else
            Place k, right1 - 80, y + 6, 80, 20
        End If
        Say k, rMain
        If rPast Then
            Ink k, MUTED
        Else
            Ink k, INK2
        End If
        Click k, i, d, 0
        right1 = right1 - w - 6
    Else
        Hide k
    End If
    k = Ix("ye" & r)
    If rSecond <> "" Then
        Place k, x + 260, y + 26, 80, 16
        Say k, rSecond
        Click k, i, d, 0
    Else
        Hide k
    End If
    k = Ix("yg" & r)
    If rTag <> "" Then
        w = WidthOf(rTag, 8.5, True) + 18
        Place k, right1 - w, y + 14, w, 22
        Tag k
        Click k, i, d, 0
        right1 = right1 - w - 8
    Else
        Hide k
    End If
    Titles Ix("yt" & r), Ix("ys" & r), left1, y + 6, right1 - left1, i, d, Oc(o).done
End Sub

Public Function MaxD(ByVal a As Double, ByVal b As Double) As Double
    MaxD = a
    If b > a Then MaxD = b
End Function

Private Sub HideDayRow(ByVal r As Long)
    Hide Ix("yl" & r)
    Hide Ix("yr" & r)
    Hide Ix("yc" & r)
    Hide Ix("yo" & r)
    Hide Ix("yt" & r)
    Hide Ix("ys" & r)
    Hide Ix("yg" & r)
    Hide Ix("ym" & r)
    Hide Ix("ye" & r)
End Sub

' ---- to-dos ---- of a repeat only one stands here: the last one that has come if it is still open, or else the next one
Private Sub FindTodos()
    Dim lastOf() As Long, nextOf() As Long, k As Long, i As Long, o() As Long, d() As Long, no As Long, nd As Long
    Unfold vToday - 400, vToday + 400, 1
    ReDim lastOf(0 To ItN + 1)
    ReDim nextOf(0 To ItN + 1)
    ReDim o(1 To OcN + 1)
    ReDim d(1 To OcN + 1)
    For k = 1 To OcN
        i = Oc(k).i
        If It(i).rep = 0 Then
            If Oc(k).done Then
                nd = nd + 1
                d(nd) = k
            Else
                no = no + 1
                o(no) = k
            End If
        Else
            If Oc(k).s <= vToday Then
                If lastOf(i) = 0 Then
                    lastOf(i) = k
                ElseIf Oc(k).s > Oc(lastOf(i)).s Then
                    lastOf(i) = k
                End If
            ElseIf Not Oc(k).done Then
                If nextOf(i) = 0 Then
                    nextOf(i) = k
                ElseIf Oc(k).s < Oc(nextOf(i)).s Then
                    nextOf(i) = k
                End If
            End If
            If Oc(k).done And Oc(k).s > vToday - 31 Then
                nd = nd + 1
                d(nd) = k
            End If
        End If
    Next k
    For i = 1 To ItN
        k = lastOf(i)
        If k > 0 Then
            If Oc(k).done Then k = 0
        End If
        If k = 0 Then k = nextOf(i)
        If k > 0 Then
            no = no + 1
            o(no) = k
        End If
    Next i
    InOrder o, no, mOpen
    mOpenN = no
    InOrder d, nd, mDone                 ' the latest first
    For k = 1 To nd \ 2
        i = mDone(k)
        mDone(k) = mDone(nd + 1 - k)
        mDone(nd + 1 - k) = i
    Next k
    mDoneN = MinL(nd, 30)
End Sub

Private Sub InOrder(ByRef src() As Long, ByVal n As Long, ByRef dst() As Long)
    Dim a() As Double, b() As Double, ix1() As Long, k As Long
    ReDim a(1 To n + 1)
    ReDim b(1 To n + 1)
    ReDim dst(1 To n + 1)
    For k = 1 To n
        a(k) = CDbl(Oc(src(k)).s) * 10
        If Oc(src(k)).allDay Then a(k) = a(k) + 1
        b(k) = CDbl(Oc(src(k)).sm) * 10000000# + It(Oc(src(k)).i).row
    Next k
    SortIndex a, b, ix1, n
    For k = 1 To n
        dst(k) = src(ix1(k))
    Next k
End Sub

Private Sub PaintTodos(ByVal x As Double, ByVal top As Double, ByVal n As Long, ByVal rows As Long)
    Dim k As Long, r As Long, o As Long, y As Double, high As Double, pages As Long
    pages = MaxL((n + rows - 1) \ rows, 1)
    If vTodoPage >= pages Then vTodoPage = 0
    PlaceAt Ix("ohead"), top
    If vShowDone Then
        Say Ix("ohead"), Msg("ui.donehead")
    Else
        Say Ix("ohead"), Msg("ui.todohead")
    End If
    k = Ix("ocount")
    If n > 0 Then
        Place k, x + 6 + WidthOf(Said(Ix("ohead")), 14, True) + 8, top + 2, 40, 28
        Say k, CStr(n)
    Else
        Hide k
    End If
    Place Ix("oadd"), x + 298, top - 1, 72, 32
    k = Ix("omore")
    If pages > 1 Then
        Place k, x + 222, top - 1, 70, 32
        Say k, (vTodoPage + 1) & " / " & pages & "  " & ChrW(8250)
    Else
        Hide k
    End If
    top = top + 40
    high = MaxL(MinL(n, rows), 1) * LINE_H + 6
    If mDoneN > 0 Then high = high + 34
    Place Ix("ocard"), x, top, 372, high
    Corner Ix("ocard"), 22
    y = top + 3
    For r = 1 To 8
        o = vTodoPage * rows + r
        If r <= rows And o <= n Then
            If vShowDone Then
                TodoRow r, mDone(o), x, y
            Else
                TodoRow r, mOpen(o), x, y
            End If
            y = y + LINE_H
        Else
            HideTodoRow r
        End If
    Next r
    k = Ix("onone")
    If n = 0 Then
        Place k, x + 16, y + 6, 340, 40
        If mDoneN > 0 Then
            Say k, Msg("ui.alldone")
        Else
            Say k, Msg("ui.notodo")
        End If
    Else
        Hide k
    End If
    k = Ix("ofold")
    If mDoneN > 0 Then
        Place k, x + 16, top + high - 34, 340, 30
        If vShowDone Then
            Say k, Msg("ui.showopen")
        Else
            Say k, Msg("ui.showdone", CStr(mDoneN))
        End If
    Else
        Hide k
    End If
End Sub

Private Sub TodoRow(ByVal r As Long, ByVal o As Long, ByVal x As Double, ByVal y As Double)
    Dim k As Long, i As Long, d As Long, right1 As Double, w As Double
    i = Oc(o).i
    d = Oc(o).s
    RowTexts o, d, True
    k = Ix("ol" & r)
    If r > 1 Then
        Place k, x + 46, y, 312, 1
    Else
        Hide k
    End If
    k = Ix("or" & r)
    Place k, x + 6, y + 1, 360, 50
    Click k, i, d, 0
    k = Ix("oo" & r)
    Place k, x + 15, y + 15, 21, 21
    Ring k, ColorAt(i), Oc(o).done
    Click k, i, d, 0
    right1 = x + 358
    k = Ix("og" & r)
    If rTag <> "" Then
        w = WidthOf(rTag, 8.5, True) + 20
        Place k, right1 - w, y + 14, w, 24
        Tag k
        Click k, i, d, 0
        right1 = right1 - w - 8
    Else
        Hide k
    End If
    Titles Ix("ot" & r), Ix("os" & r), x + 46, y + 6, right1 - x - 46, i, d, Oc(o).done
End Sub

Private Sub HideTodoRow(ByVal r As Long)
    Hide Ix("ol" & r)
    Hide Ix("or" & r)
    Hide Ix("oo" & r)
    Hide Ix("ot" & r)
    Hide Ix("os" & r)
    Hide Ix("og" & r)
End Sub
