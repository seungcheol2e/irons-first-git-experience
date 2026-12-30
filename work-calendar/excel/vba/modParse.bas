Option Explicit
' Reads a schedule written as one line - the same rules, with the same patterns, as the web app (js/parse.js).
' 1) dates, times and lengths become marks  2) marks joined by "~", "from", "until" are bound together  3) what is left is the title
' Marks: [D day]  [T minutes how]  [L minutes]  [S days] - how: a morning, p afternoon, = 24 hours, ? not said

Public PFound As Boolean                 ' something besides a title was understood
Public PHasDate As Boolean
Public PHasTime As Boolean
Public PHasRepeat As Boolean
Public PHasPlace As Boolean

Private ln As String                     ' the line being read
Private mk1 As String                    ' the brackets of a mark
Private mk2 As String
Private today As Long
Private monday As Long                   ' of this week
Private pRep As Long
Private pDays As Long
Private bare As Boolean                  ' only a weekday was given
Private leaveIt As Boolean

' freeDay: the day to use when the line has none. The result goes to slot READ1
Public Sub ReadLine(ByVal text As String, ByVal freeDay As Long, ByVal workFrom As Long, ByVal workTo As Long)
    Dim d1 As Long, d2 As Long, till As Long, upto As Boolean, late As Boolean, dueTime As Boolean, todo As Boolean, away As Boolean
    Dim a As Long, b As Long, size As Long, at As Long, rest As String, k1 As String, k2 As String, place As String, title As String, cat As String, r As Long, v As Variant
    today = TodayNo()
    monday = WeekStart(today, 1)
    mk1 = RawText("mark1")
    mk2 = RawText("mark2")
    pRep = 0
    pDays = 0
    bare = False
    ln = " " & Left$(Tidied(text), 300) & " "

    ' repeats
    Swap "r1"
    If pRep = 0 Then Swap "r2"
    If pRep = 0 Then Swap "r3"
    If pRep = 0 Then Swap "r4"
    If pRep = 0 Then Swap "r5"
    If pRep = 0 Then Swap "r6"
    If pRep = 0 Then Swap "r7"
    If pRep = 0 Then Swap "r8"
    PHasRepeat = (pRep > 0)

    ' dates
    For r = 1 To 22
        Swap "d" & r
    Next r

    ' times and lengths (t5 = 15:00 before t3 and t4, so that its 00 is not read as midnight in "15:00 to 5")
    For Each v In Split("t1 t2 t5 t3 t4 t6 t7", " ")
        Swap CStr(v)
    Next v

    ' binding
    late = RxTest("rx.late", ln)
    Swap "b0"
    a = -1
    b = -1
    If RxFind("rx.b1", ln, 1) Then
        d1 = CLng(RxG(1))
        d2 = CLng(RxG(2))
        If d2 < d1 And bare Then d2 = d2 + 7
        ln = RxCut(ln)
    ElseIf pRep > 0 And RxFind("rx.b2", ln, 1) Then
        till = CLng(RxG(1))
        ln = RxCut(ln)
        If RxFind("rx.b3", ln, 1) Then
            d1 = CLng(RxG(1))
            ln = RxCut(ln)
        End If
    ElseIf RxFind("rx.b4", ln, 1) Then
        d1 = CLng(RxG(1))
        upto = (RxG(2) <> "")
        at = RxAt
        ln = RxCut(ln)
        rest = Mid$(ln, at)
        If RxFind("rx.b5", rest, 1) Then ln = Left$(ln, at - 1) & RxCut(rest)
    End If
    If RxFind("rx.b6", ln, 1) Then
        size = CLng(RxG(1))
        ln = RxCut(ln)
        If d2 = 0 And size >= 1 Then
            If d1 = 0 Then d2 = freeDay + size - 1 Else d2 = d1 + size - 1
        End If
    End If
    size = 0
    If RxFind("rx.b7", ln, 1) Then
        k1 = RxG(2)
        k2 = RxG(4)
        a = Hour1(CLng(RxG(1)), k1, late)
        b = CLng(RxG(3))
        If k1 = "?" And k2 = "p" And a > b Then a = a - 720
        Do While b <= a                  ' 10 to 2 is two in the afternoon, 22 to 2 is two in the morning
            If k2 = "?" Then b = b + 720 Else b = b + 1440
        Loop
        ln = RxCut(ln)
    ElseIf RxFind("rx.b8", ln, 1) Then
        a = Hour1(CLng(RxG(1)), RxG(2), late)
        dueTime = (RxG(3) <> "")
        ln = RxCut(ln)
        If RxFind("rx.b9", ln, 1) Then ln = RxG(1) & Mid$(ln, RxEnd)
    End If
    If RxFind("rx.b10", ln, 1) Then
        size = CLng(RxG(1))
        ln = RxCut(ln)
    End If
    Swap "b11"                           ' a second date or time is not used

    ' place: "@ somewhere", "at ... we ..."
    For r = 1 To 3
        If RxFind("rx.p" & r, ln, 1) Then
            place = RxG(1)
            ln = RxCut(ln)
            place = Trimmed(place)
            Exit For
        End If
    Next r
    PHasPlace = (place <> "")

    ' what it is
    If RxFind("rx.todo", ln, 1) Then
        todo = True
        ln = RxCut(ln)
    End If
    title = Trimmed(ln)
    cat = Guess(title)
    away = (cat = "off" Or cat = "trip")
    If upto And away And d2 = 0 Then     ' "holiday until Friday" = from now until Friday
        d2 = d1
        d1 = freeDay
        upto = False
    End If
    If b < 0 And size = 0 And d2 = 0 Then
        If upto Or dueTime Then
            todo = True
        ElseIf RxTest("rx.due", title) Then
            todo = True
        End If
    End If
    If a < 0 Then
        If RxFind("rx.half", title, 1) Then
            If RxG(1) = Msg("am") Then a = workFrom Else a = workTo - 240
            b = a + 240
        End If
    End If

    PHasDate = (d1 > 0 Or d2 > 0)
    PHasTime = (a >= 0)
    If d1 = 0 Then
        d1 = freeDay
        If pRep > 0 And pDays > 0 Then
            Do While Not HasBit(pDays, DowOf(d1))
                d1 = d1 + 1
            Loop
        End If
    ElseIf bare And a >= 0 And d1 = today And pRep = 0 Then
        If a <= NowMin() Then            ' today's weekday, but the time has passed: next week
            d1 = d1 + 7
            If d2 > 0 Then d2 = d2 + 7
        End If
    End If
    If pRep = 2 Then d1 = Workday(d1, 0)
    If till < d1 Then till = 0
    If d2 < d1 Then d2 = d1

    Blank READ1
    It(READ1).title = title
    It(READ1).cat = cat
    It(READ1).todo = todo
    It(READ1).place = place
    It(READ1).d1 = d1
    It(READ1).d2 = d2
    It(READ1).rep = pRep
    It(READ1).till = till
    If pRep = 3 Or pRep = 4 Then
        It(READ1).days = pDays
        If pDays = 0 Then It(READ1).days = Bit(DowOf(d1))
    End If
    If a >= 0 Then
        It(READ1).allDay = False
        It(READ1).t1 = a Mod 1440
        If todo Then
            It(READ1).d2 = d1
        Else
            If b < 0 Then
                If size > 0 Then b = a + size Else b = a + 60
            End If
            It(READ1).t2 = b Mod 1440
            If d2 = d1 Then It(READ1).d2 = d1 + b \ 1440
        End If
    ElseIf todo Then
        It(READ1).d2 = d1
    End If
    PFound = (PHasDate Or PHasTime Or PHasRepeat Or PHasPlace Or todo)
End Sub

' Line breaks, odd dashes and full-width signs -> plain ones
Private Function Tidied(ByVal s As String) As String
    Dim i As Long, v As Variant
    s = Replace(Replace(Replace(s, vbCr, " "), vbLf, " "), vbTab, " ")
    s = Replace(Replace(s, mk1, ""), mk2, "")
    For Each v In Split(RawText("plain"), "|")
        For i = 1 To Len(v) - 1
            s = Replace(s, Mid$(v, i, 1), Right$(v, 1))
        Next i
    Next v
    Tidied = s
End Function

Private Function Mark(ByVal kind As String, ByVal n As Long) As String
    Mark = mk1 & kind & CStr(n) & mk2
End Function

Private Function DMark(ByVal n As Long) As String
    If n = 0 Then leaveIt = True Else DMark = Mark("D", n)
End Function

' Every place where the pattern fits is replaced by what Rewrite says
Private Sub Swap(ByVal key As String)
    Dim src As String, out As String, t As String, done As Long, a As Long, b As Long
    src = ln
    done = 1
    Do While RxFind("rx." & key, src, done)
        a = RxAt
        b = RxEnd
        If b = a Then Exit Do
        leaveIt = False
        t = Rewrite(key)
        If leaveIt Then t = Mid$(src, a, b - a)
        out = out & Mid$(src, done, a - done) & t
        done = b
    Loop
    If done > 1 Then ln = out & Mid$(src, done)
End Sub

Private Function DowNo(ByVal c As String) As Long
    DowNo = InStr(RawText("dow"), c) - 1
End Function

Private Function DaysOf(ByVal s As String) As Long
    Dim i As Long, d As Long
    For i = 1 To Len(s)
        d = DowNo(Mid$(s, i, 1))
        If d >= 0 Then
            If Not HasBit(DaysOf, d) Then DaysOf = DaysOf + Bit(d)
        End If
    Next i
End Function

' this week 0, next week 1, the week after 2, last week -1
Private Function WeekWord(ByVal s As String) As Long
    Select Case PieceNo("weekword", s)
    Case 0, 1, 2: WeekWord = 1
    Case 3: WeekWord = 2
    Case 4, 5: WeekWord = -1
    End Select
End Function

' A date without a year: long past means next year (written in December, 1/5 is January)
Private Function Near(ByVal m As Long, ByVal d As Long) As Long
    Dim y As Long, n As Long
    y = Year(today)
    If m < 1 Or m > 12 Or d < 1 Then Exit Function
    If d > DaysIn(y, m) And Not (m = 2 And d = 29) Then Exit Function
    n = DayNo(y, m, d)
    If n < today - 60 Then
        n = DayNo(y + 1, m, d)
    ElseIf n > today + 305 Then
        n = DayNo(y - 1, m, d)
    End If
    Near = n
End Function

Private Function NextDow(ByVal c As String) As Long
    NextDow = today + (DowNo(c) - DowOf(today) + 7) Mod 7
End Function

Private Function Num(ByVal s As String) As Long
    If IsDigits(s) Then Num = CLng(s)
End Function

Private Function HanNo(ByVal s As String) As Long
    If IsDigits(s) Then HanNo = CLng(s) Else HanNo = InStr(RawText("han"), s & "=")
    If Not IsDigits(s) And HanNo > 0 Then HanNo = CLng(Mid$(RawText("han"), HanNo + 2, 1))
End Function

' [T minutes how] for an hour as it was written; "" when there is no such time
Private Function TMark(ByVal ap As String, ByVal h As Long, ByVal m As Long, ByVal lead As String) As String
    Dim k As String
    If h > 24 Or m > 59 Then Exit Function
    If ap = "" Then
        k = "?"
        If h > 12 Or h = 0 Or Left$(lead, 1) = "0" Then k = "="
    ElseIf RxIn("morning", ap) Then
        k = "a"
        If h = 12 Then h = 0
    Else
        k = "p"
        If h < 12 And Not (RxIn("night", ap) And h < 5) Then h = h + 12
    End If
    TMark = mk1 & "T" & CStr(h * 60 + m) & k & mk2
End Function

Private Function RxIn(ByVal list As String, ByVal s As String) As Boolean
    RxIn = (InStr("|" & RawText(list) & "|", "|" & s & "|") > 0) Or (InStr("aA", Left$(s, 1)) > 0 And list = "morning")
End Function

' An hour without morning or afternoon: 1 to 6 is the afternoon (and 7, for an evening)
Private Function Hour1(ByVal t As Long, ByVal k As String, ByVal late As Boolean) As Long
    Hour1 = t
    If k <> "?" Then Exit Function
    If (t \ 60 >= 1 And t \ 60 <= 6) Or (t \ 60 = 7 And late) Then Hour1 = t + 720
End Function

' What stands in place of a match. leaveIt = True: leave it as it was
Private Function Rewrite(ByVal key As String) As String
    Dim a As String, b As String, c As String, d As String, e As String, f As String, n As Long, m As Long, k As Long, t As Long
    a = RxG(1)
    b = RxG(2)
    c = RxG(3)
    d = RxG(4)
    e = RxG(5)
    f = RxG(6)
    Select Case key
    Case "r1", "r2", "r4"
        If key = "r1" Then pRep = 4 Else pRep = 3
        pDays = DaysOf(a)
        Rewrite = " "
    Case "r3"
        pRep = 2
        Rewrite = " "
    Case "r5"
        pRep = 1
        Rewrite = " "
    Case "r6"
        If a = Msg("w.week2") Then pRep = 4 Else pRep = 3
        Rewrite = " "
    Case "r7"
        Rewrite = Monthly(a, b, c, d)
    Case "r8"
        pRep = 7
        Rewrite = " "

    Case "d1"
        Rewrite = DMark(RealDay(Num(a), Num(b), Num(c)))
    Case "d2"
        Rewrite = a & DMark(RealDay(2000 + Num(b), Num(d), Num(e)))
    Case "d3"
        If a = "" Then
            Rewrite = DMark(Near(Num(b), Num(c)))
        ElseIf a = Msg("w.nextyear") Then
            Rewrite = DMark(RealDay(Year(today) + 1, Num(b), Num(c)))
        Else
            Rewrite = DMark(RealDay(Year(today), Num(b), Num(c)))
        End If
    Case "d4"
        n = Near(Num(a), 28)
        If n > 0 Then n = AddMonths(MonthStart(n), 1) - 1
        Rewrite = DMark(n)
    Case "d5"
        m = 1
        If a = Msg("w.last") Then m = -1
        If InStr(a, Msg("w.this")) > 0 Then m = 0
        m = AddMonths(MonthStart(today), m)
        If c <> "" Then
            n = AddMonths(m, 1) - 1
        ElseIf Num(b) >= 1 And Num(b) <= DaysIn(Year(m), Month(m)) Then
            n = m + Num(b) - 1
        End If
        Rewrite = DMark(n)
    Case "d6", "d7", "d8"
        Rewrite = a & DMark(Near(Num(b), Num(c)))
    Case "d9"
        Rewrite = a
    Case "d10"
        Select Case PieceNo("dayword", OneLine(Mid$(ln, RxAt, RxEnd - RxAt), 20))
        Case 0, 1, 2: n = 2
        Case 3: n = 3
        Case 4, 5: n = 0
        Case 6, 7, 8: n = 1
        Case 9: n = -1
        Case Else: n = -2
        End Select
        Rewrite = DMark(today + n)
    Case "d11"
        If b = "" Then
            n = today + 15
        Else
            k = HanNo(a)
            If k = 0 Then
                n = 0
            ElseIf b = Msg("w.workday") Then
                n = Workday(today, k)
            ElseIf InStr(b, Msg("w.wk")) > 0 Then
                n = today + k * 7
            ElseIf b = Msg("w.day") Then
                n = today + k
            Else
                n = AddMonths(today, k)
            End If
        End If
        Rewrite = DMark(n)
    Case "d12"
        m = monday + WeekWord(a) * 7
        Rewrite = Mark("D", m + (DowNo(b) + 6) Mod 7)
        If c <> "" Then Rewrite = Rewrite & "~" & Mark("D", m + (DowNo(c) + 6) Mod 7)
    Case "d13"
        Rewrite = " " & Mark("D", monday + WeekWord(a) * 7 + 5)
    Case "d14"
        Rewrite = Mark("D", monday + WeekWord(a) * 7 + 4) & Msg("w.until")
    Case "d15"
        Rewrite = Mark("D", monday + WeekWord(a) * 7)
    Case "d16"
        Rewrite = a & Mark("D", AddMonths(MonthStart(today), 1) - 1)
    Case "d17"
        n = NextDow(b)
        Rewrite = a & Mark("D", n) & "~" & Mark("D", n + (DowNo(c) - DowNo(b) + 7) Mod 7)
    Case "d18"
        bare = True
        Rewrite = Mark("D", NextDow(a))
    Case "d19"
        If b <> "" Then Rewrite = mk1 & "S" & b & mk2 Else Rewrite = mk1 & "S" & c & mk2
    Case "d20", "d22"
        n = CLng(b)
        n = RealDay(Year(n), Month(n), Num(c))
        If n > 0 And n < CLng(b) Then n = AddMonths(n, 1)
        Rewrite = a & DMark(n)
    Case "d21"
        k = Num(b)
        If k < 1 Or k > 31 Then
            n = 0
        Else
            n = MonthStart(today) + k - 1
            If n < today Or k > DaysIn(Year(today), Month(today)) Then
                m = AddMonths(MonthStart(today), 1)
                Do While DaysIn(Year(m), Month(m)) < k
                    m = AddMonths(m, 1)
                Loop
                n = m + k - 1
            End If
        End If
        Rewrite = a & DMark(n)

    Case "t1"
        If a <> "" Then t = NowMin() + Num(a) * 60 Else t = NowMin() + Num(b)
        n = t \ 1440
        t = ((t Mod 1440 + 4) \ 5) * 5
        Rewrite = Mark("D", today + n) & " " & mk1 & "T" & CStr(t) & "=" & mk2
    Case "t2"
        If d <> "" Then
            t = HanNo(d) * 60
        Else
            If Val(a) > 9000 Then a = "9000"
            t = CLng(Int(Val(a) * 60 + 0.5)) + Num(b)
        End If
        If c <> "" Or e <> "" Then t = t + 30
        Rewrite = Mark("L", t)
    Case "t3"
        If e = Msg("w.half") Then t = 30 Else t = Num(f)
        a = TMark(a, Num(b), 0, "")
        c = TMark(c, Num(d), t, "")
        If a = "" Or c = "" Then leaveIt = True
        Rewrite = " " & a & "~" & c
    Case "t4"
        If d <> "" Then t = 30 Else t = Num(c)
        a = TMark(a, Num(b), t, "")
        If a = "" Then leaveIt = True
        Rewrite = " " & a
    Case "t5"
        a = TMark(a, Num(b), Num(c), b)
        If a = "" Then leaveIt = True
        Rewrite = " " & a
    Case "t6"
        If a = Msg("w.noon") Then Rewrite = mk1 & "T720=" & mk2 Else Rewrite = mk1 & "T1440=" & mk2
    Case "t7"
        Rewrite = mk1 & "L" & a & mk2

    Case "b0"
        Rewrite = a & " "
    Case "b11"
        Rewrite = " "
    Case Else
        leaveIt = True
    End Select
End Function

' "every month on the 5th", "on the last day", "on the second Tuesday"
Private Function Monthly(ByVal d As String, ByVal fin As String, ByVal nth As String, ByVal w As String) As String
    Dim first As Long, n As Long, k As Long
    first = MonthStart(today)
    k = Num(d)
    If d <> "" And (k < 1 Or k > 31) Then
        leaveIt = True
        Exit Function
    End If
    pRep = 5
    Monthly = " "
    If fin <> "" Then k = 31
    If k > 28 Then                       ' begins in a month that has this day, so that the meaning stays
        n = first
        Do While DaysIn(Year(n), Month(n)) < k Or n + k - 1 < today
            n = AddMonths(n, 1)
        Loop
        Monthly = Mark("D", n + k - 1) & " "
    ElseIf k > 0 Then
        n = first + k - 1
        If n < today Then n = AddMonths(n, 1)
        Monthly = Mark("D", n) & " "
    ElseIf nth <> "" Then
        pRep = 6
        Select Case PieceNo("nthword", nth)
        Case 0, 1: k = 0
        Case 2: k = 1
        Case 3: k = 2
        Case 4: k = 3
        Case Else: k = 4
        End Select
        Do
            n = first + (DowNo(w) - DowOf(first) + 7) Mod 7 + k * 7
            If n >= today And (k < 4 Or Month(n) = Month(first)) Then Exit Do
            first = AddMonths(first, 1)
        Loop
        Monthly = Mark("D", n) & " "
    End If
End Function

' Without empty brackets, loose signs and particles at the ends
Private Function Trimmed(ByVal s As String) As String
    Dim i As Long
    Do While RxFind("rx.y1", s, 1) And i < 20
        s = RxCut(s)
        i = i + 1
    Loop
    s = " " & OneLine(s, 400) & " "
    If RxFind("rx.y2", s, 1) Then s = Mid$(s, RxEnd)
    If RxFind("rx.y3", s, 1) Then s = Left$(s, RxAt - 1)
    Trimmed = OneLine(s, 100)
End Function

' The category, from the words in the title: first a category that is named there, and of these the names the user gave
Public Function Guess(ByVal title As String) As String
    Dim c As Long, v As Variant, turn As Long, fits As Boolean
    For turn = 1 To 2
        For c = 1 To CatN
            If Len(CatName(c)) > 1 And InStr(title, CatName(c)) > 0 And IsOurs(c) = (turn = 2) Then
                fits = True
                If CatId(c) = "meet" Then fits = Not RxTest("rx.room", title)
                If fits Then
                    Guess = CatId(c)
                    Exit Function
                End If
            End If
        Next c
    Next turn
    For Each v In Split("off trip edu meet etc", " ")
        If HasCat(CStr(v)) Then
            If RxTest("rx.w." & v, title) Then
                Guess = CStr(v)
                Exit Function
            End If
        End If
    Next v
    If HasCat("work") Then
        Guess = "work"
    ElseIf CatN > 0 Then
        Guess = CatId(1)
    Else
        Guess = "etc"
    End If
End Function

' One of the categories the file came with, under its own name
Private Function IsOurs(ByVal c As Long) As Boolean
    Dim n As Long
    n = PieceNo("cat.ids", CatId(c))
    If n >= 0 Then IsOurs = (CatName(c) = Piece("cat.names", n))
End Function

Private Function HasCat(ByVal id As String) As Boolean
    Dim c As Long
    For c = 1 To CatN
        If CatId(c) = id Then HasCat = True
    Next c
End Function
