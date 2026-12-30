Option Explicit
' Reads a schedule written as one line - with the same patterns, in the same order, as the web app (js/parse.js).
' 1) dates, times and lengths become marks  2) marks joined by "~", "from", "until" are bound together  3) what is left is the title
' Marks: [D day]  [R first day of a repeat]  [T minutes how]  [L minutes]  [S days] - how: a morning, p afternoon, = 24 hours, ? not said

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
Private workEnd As Long
Private pRep As Long
Private pDays As Long
Private due As Boolean                   ' "until every Friday"
Private bare As Boolean                  ' only a weekday was given
Private loose As Boolean                 ' only the day of a month was given
Private whole As Boolean                 ' "all day long"
Private late As Boolean                  ' something for an evening
Private ownD As Long                     ' every month on this day (0 = no) ...
Private ownK As Long                     ' ... or on the k-th weekday w, k from 0 (-1 = no)
Private ownW As Long
Private dFrom As Long                    ' what the marks say: days (0 = nothing) ...
Private dTo As Long
Private since As Long                    ' ... the time in which it repeats ...
Private till As Long
Private span As Long
Private tFrom As Long                    ' ... and minutes (-1 = nothing)
Private tTo As Long
Private size As Long

Private g(1 To 6) As String              ' the groups of the match being rewritten
Private was As String                    ' and all of it
Private leaveIt As Boolean

' freeDay: the day to use when the line has none; asToday: the day to read it on (0 = today). The result goes to slot READ1
Public Sub ReadLine(ByVal text As String, ByVal freeDay As Long, ByVal workFrom As Long, ByVal workTo As Long, Optional ByVal asToday As Long = 0)
    Dim upto As Boolean, dueTime As Boolean, todo As Boolean, title As String, place As String, k1 As String, k2 As String, n As Long
    today = asToday
    If today = 0 Then today = TodayNo()
    monday = WeekStart(today, 1)
    workEnd = workTo
    pRep = 0
    pDays = 0
    due = False
    bare = False
    loose = False
    whole = False
    ownD = 0
    ownK = -1
    dFrom = 0
    dTo = 0
    since = 0
    till = 0
    span = 0
    tFrom = -1
    tTo = -1
    size = 0
    ln = " " & Left$(Tidied(text), 300) & " "

    For n = 1 To 7                       ' other words for the same thing
        Swap "n" & n
    Next n
    Swap "n10"                           ' "weekly meeting (12th floor)"
    Swap "n8"
    Swap "n9"
    For n = 1 To 8                       ' repeats: the first that fits
        If pRep = 0 Then Swap "r" & n
    Next n
    PHasRepeat = (pRep > 0)
    For n = 1 To 29                      ' dates
        Swap "d" & n
    Next n
    Swap "d28"                           ' "from the 5th until the 7th" - now that the 5th is known
    For n = 1 To 12                      ' times and lengths
        Swap "t" & n
    Next n

    ' binding: days
    upto = due
    late = RxTest("rx.late", ln)
    Swap "b1"
    Swap "b2"
    Swap "b17"                           ' "report (~1/15)"
    If pRep = 7 Then ln = Replace(ln, mk1 & "D", mk1 & "R", 1, 1)
    If pRep > 0 Then
        If Take("b3") Then               ' every month from the 5th to the 7th
            dFrom = CLng(RxG(1))
            dTo = CLng(RxG(2))
        ElseIf Take("b4") Then
            dFrom = CLng(RxG(1))
            upto = (RxG(2) <> "")
            Trail
        End If
        If Take("b5") Then
            since = CLng(RxG(1))
            till = CLng(RxG(2))
        Else
            If Take("b6") Then till = CLng(RxG(1))
            If Take(IIf(dFrom = 0, "b7", "b8")) Then since = CLng(RxG(1))
        End If
        If since > 0 And dFrom = 0 Then
            dFrom = since
        ElseIf since > 0 And (ownD > 0 Or ownK >= 0) Then
            n = dTo - dFrom
            dFrom = OwnDay(since)
            If dTo > 0 Then dTo = dFrom + n
        End If
    ElseIf Take("b5") Then
        dFrom = CLng(RxG(1))
        dTo = CLng(RxG(2))
        If dTo < dFrom And bare Then
            dTo = dTo + 7
        ElseIf dTo < dFrom And loose Then
            dTo = AddMonths(dTo, 1)
        End If
    ElseIf Take("b9") Then
        dFrom = CLng(RxG(1))
        upto = (RxG(2) <> "")
        Trail
    End If
    If Take("b11") And dTo = 0 Then
        span = CLng(RxG(1))
        If dFrom = 0 Then n = freeDay + span - 1 Else n = dFrom + span - 1
        If span < 1 Then
            n = 0
        ElseIf pRep = 1 Or pRep = 2 Or ((pRep = 3 Or pRep = 4) And span >= 7) Then
            If till = 0 Then till = n    ' "every day for three days"
        Else
            dTo = n
        End If
    End If

    ' binding: times
    If Take("b12") Then
        k1 = RxG(2)
        k2 = RxG(4)
        tFrom = Hour1(CLng(RxG(1)), k1)
        tTo = CLng(RxG(3))
        If k1 = "?" And k2 = "p" And tFrom > tTo Then tFrom = tFrom - 720
        Do While tTo <= tFrom            ' 10 to 2 is two in the afternoon, 22 to 2 is two in the morning
            If k2 = "?" Then tTo = tTo + 720 Else tTo = tTo + 1440
        Loop
    ElseIf Take("b13") Then
        tFrom = Hour1(CLng(RxG(1)), RxG(2))
        dueTime = (RxG(3) <> "")
        If RxFind("rx.b14", ln, 1) Then ln = RxG(1) & Mid$(ln, RxEnd)
    End If
    If tFrom >= 0 Then
        If Take("b15") Then size = CLng(RxG(1))
    End If
    Swap "b16"                           ' a second date or time goes back into the title

    ' place: "@ somewhere", "at ... we ..."
    For n = 1 To 5
        If RxFind("rx.p" & n, ln, 1) Then
            place = RxG(1)
            title = RxCut(ln)
            If n > 3 Then
                If RxTest("rx.noplace", place) Then place = ""
            End If
            If place <> "" Then
                place = Trimmed(place)
                ln = title
                Exit For
            End If
        End If
    Next n
    PHasPlace = (place <> "")

    ' what it is
    todo = Take("todo")
    title = Trimmed(ln)
    If upto And dTo = 0 And pRep = 0 Then
        If RxTest("rx.away", title) Then ' "holiday until Friday" = from now until Friday
            dTo = dFrom
            dFrom = freeDay
            upto = False
        End If
    End If
    If tTo < 0 And size = 0 And dTo = 0 And Not todo Then
        todo = (upto Or dueTime)
        If Not todo Then todo = RxTest("rx.due", title)
    End If
    If tFrom < 0 Then
        If RxFind("rx.half", title, 1) Then
            If RxG(1) = Msg("am") Then tFrom = workFrom Else tFrom = workTo - 240
            tTo = tFrom + 240
        End If
    End If

    PHasDate = (dFrom > 0 Or dTo > 0)
    PHasTime = (tFrom >= 0 Or whole)
    If pDays > 0 Then
        If dFrom = 0 Then dFrom = freeDay
        Do While Not HasBit(pDays, DowOf(dFrom))
            dFrom = dFrom + 1
        Loop
    ElseIf dFrom = 0 Then
        dFrom = freeDay
    ElseIf bare And tFrom >= 0 And dFrom = TodayNo() And pRep = 0 Then
        If tFrom <= NowMin() Then        ' today's weekday, but the time has passed: next week
            dFrom = dFrom + 7
            If dTo > 0 Then dTo = dTo + 7
        End If
    End If
    If todo And tFrom = 1440 Then        ' "until midnight" is the end of that day
        tFrom = 1439
    ElseIf tFrom >= 1440 Then            ' midnight, one at night: already the next day
        tFrom = tFrom - 1440
        dFrom = dFrom + 1
        If tTo >= 0 Then tTo = tTo - 1440
        If dTo > 0 Then dTo = dTo + 1
    End If
    If (pRep = 3 Or pRep = 4) And pDays = 0 Then pDays = Bit(DowOf(dFrom))
    If pRep = 2 Then dFrom = Workday(dFrom, 0)
    If till < dFrom Then till = 0
    If dTo < dFrom Then dTo = dFrom

    Blank READ1
    It(READ1).title = title
    It(READ1).cat = Guess(title)
    It(READ1).todo = todo
    It(READ1).place = place
    It(READ1).d1 = dFrom
    It(READ1).d2 = dTo
    It(READ1).rep = pRep
    It(READ1).days = pDays
    It(READ1).till = till
    If todo Then It(READ1).d2 = dFrom
    If tFrom >= 0 Then
        It(READ1).allDay = False
        It(READ1).t1 = tFrom
    End If
    If tFrom >= 0 And Not todo Then
        If tTo < 0 Then
            If size > 0 Then tTo = tFrom + size Else tTo = tFrom + 60
        End If
        It(READ1).t2 = tTo Mod 1440
        If dTo = dFrom Then It(READ1).d2 = dFrom + tTo \ 1440
    End If
    PFound = (PHasDate Or PHasTime Or PHasRepeat Or PHasPlace Or todo)
End Sub

' One space for every kind of gap, plain dashes and colons
Public Function Tidied(ByVal s As String) As String
    Dim i As Long, v As Variant
    mk1 = RawText("mark1")
    mk2 = RawText("mark2")
    For Each v In Split("9 10 11 12 13 160 8192 8193 8194 8195 8196 8197 8198 8199 8200 8201 8202 8232 8233 8239 12288 65279", " ")
        s = Replace(s, ChrW(CLng(v)), " ")
    Next v
    Do While InStr(s, "  ") > 0
        s = Replace(s, "  ", " ")
    Loop
    For Each v In Split(RawText("plain"), "|")
        For i = 1 To Len(v) - 1
            s = Replace(s, Mid$(v, i, 1), Right$(v, 1))
        Next i
    Next v
    Tidied = Replace(Replace(s, mk1, ""), mk2, "")
End Function

Private Function Mark(ByVal kind As String, ByVal n As Long) As String
    Mark = mk1 & kind & CStr(n) & mk2
End Function

Private Function DMark(ByVal n As Long) As String
    If n = 0 Then leaveIt = True Else DMark = Mark("D", n)
End Function

' Every place where the pattern fits is replaced by what Rewrite says
Private Sub Swap(ByVal key As String)
    ln = Swapped(key, ln)
End Sub

Private Function Swapped(ByVal key As String, ByVal src As String) As String
    Dim out As String, t As String, done As Long, a As Long, b As Long, k As Long
    done = 1
    Do While RxFind("rx." & key, src, done)
        a = RxAt
        b = RxEnd
        If b = a Then Exit Do
        For k = 1 To 6
            g(k) = RxG(k)
        Next k
        was = Mid$(src, a, b - a)
        leaveIt = False
        t = Rewrite(key)
        If leaveIt Then t = was
        out = out & Mid$(src, done, a - done) & t
        done = b
    Loop
    Swapped = out & Mid$(src, done)
End Function

' The first match leaves the line; its groups can still be asked for
Private Function Take(ByVal key As String) As Boolean
    Take = RxFind("rx." & key, ln, 1)
    If Take Then ln = RxCut(ln)
End Function

' What hangs on the date just taken: "from Wednesday", "moved to Wednesday"
Private Sub Trail()
    Dim at As Long, rest As String
    at = RxAt
    rest = Mid$(ln, at)
    If RxFind("rx.b10", rest, 1) Then ln = Left$(ln, at - 1) & RxCut(rest)
End Sub

Private Function DowNo(ByVal c As String) As Long
    DowNo = InStr(RawText("dow"), c) - 1
End Function

' "Mon to Fri", "Mon, Wed" -> the days as bits; 0 when one comes twice (then it is some other word)
Private Function DaysOf(ByVal s As String) As Long
    Dim i As Long, d As Long, first As Long, last As Long, twice As Boolean
    s = Replace(Replace(s, Msg("w.dow1"), ""), Msg("w.dow2"), "")
    first = -1
    For i = 1 To Len(s)
        d = DowNo(Mid$(s, i, 1))
        If d >= 0 Then
            If HasBit(DaysOf, d) Then twice = True Else DaysOf = DaysOf + Bit(d)
            If first < 0 Then first = d
            last = d
        End If
    Next i
    If InStr(s, "~") > 0 Or InStr(s, "-") > 0 Or InStr(s, Msg("w.from")) > 0 Then
        DaysOf = Bit(last)
        Do While first <> last
            DaysOf = DaysOf + Bit(first)
            first = (first + 1) Mod 7
        Loop
    ElseIf twice Then
        DaysOf = 0
    End If
End Function

' this week 0, next week 1, the week after 2, last week -1
Private Function WeekWord(ByVal s As String) As Long
    Select Case PieceNo("weekword", s)
    Case 0, 1, 2: WeekWord = 1
    Case 3: WeekWord = 2
    Case 4, 5: WeekWord = -1
    End Select
End Function

' first 0, second 1 ... fifth and last 4
Private Function NthNo(ByVal s As String) As Long
    If IsDigits(Left$(s, 1)) Then
        NthNo = CLng(Left$(s, 1)) - 1
    Else
        NthNo = MinL(4, MaxL(0, PieceNo("nthword", s) - 1))
    End If
End Function

' A date without a year: long past means next year (written in December, 1/5 is January)
Private Function Near(ByVal m As Long, ByVal d As Long) As Long
    Dim y As Long, n As Long
    y = Year(today)
    If m < 1 Or m > 12 Or d < 1 Or d > 31 Then Exit Function
    n = DayNo(y, m, d)
    If n < today - 60 Then
        y = y + 1
    ElseIf n > today + 305 Then
        y = y - 1
    End If
    Near = RealDay(y, m, d)              ' 0 when that year has no such day
End Function

Private Function NextDow(ByVal c As String) As Long
    NextDow = today + (DowNo(c) - DowOf(today) + 7) Mod 7
End Function

Private Function MonthEnd(ByVal n As Long) As Long
    MonthEnd = AddMonths(MonthStart(n), 1) - 1
End Function

' The first day of this month, or of next month
Private Function MonthOf(ByVal s As String) As Long
    Dim k As Long
    k = 1
    If s = Msg("w.last") Then k = -1
    If InStr(s, Msg("w.this")) > 0 Then k = 0
    MonthOf = AddMonths(MonthStart(today), k)
End Function

' The k-th weekday of the month that begins on day first
Private Function NthOf(ByVal first As Long, ByVal w As Long, ByVal k As Long) As Long
    NthOf = first + (w - DowOf(first) + 7) Mod 7 + k * 7
End Function

' The first day from since on that "every month on ..." means. Months without a 31st or a fifth Monday are passed over,
' so that "the last day" and "the last Monday" keep their meaning
Private Function OwnDay(ByVal from As Long) As Long
    Dim first As Long
    first = MonthStart(from)
    Do
        If ownD > 0 Then OwnDay = first + ownD - 1 Else OwnDay = NthOf(first, ownW, ownK)
        If OwnDay >= from And OwnDay <= MonthEnd(first) Then Exit Do
        first = AddMonths(first, 1)
    Loop
End Function

Private Function Num(ByVal s As String) As Long
    If IsDigits(s) Then Num = CLng(s)
End Function

Private Function HanNo(ByVal s As String) As Long
    If IsDigits(s) Then HanNo = CLng(s) Else HanNo = InStr(RawText("han"), s & "=")
    If Not IsDigits(s) And HanNo > 0 Then HanNo = CLng(Mid$(RawText("han"), HanNo + 2, 1))
End Function

Private Function SpanNo(ByVal s As String) As Long
    SpanNo = CLng(Mid$("01020304051015", PieceNo("spanword", s) * 2 + 1, 2))
End Function

Private Function TimeMark(ByVal t As Long, ByVal how As String) As String
    TimeMark = mk1 & "T" & CStr(t) & how & mk2
End Function

' The mark for an hour as it was written; there may be no such time
Private Function TMark(ByVal ap As String, ByVal h As Long, ByVal m As Long, ByVal lead As String) As String
    Dim k As String
    If h > 24 Or m > 59 Then
        leaveIt = True
        Exit Function
    End If
    If ap = "" Then
        k = "?"
        If h > 12 Or h = 0 Or Left$(lead, 1) = "0" Then k = "="
    ElseIf PieceNo("morning", ap) >= 0 Or InStr("aA", Left$(ap, 1)) > 0 Then
        k = "a"
        If h = 12 Then h = 0
    Else
        k = "p"
        If ap = Msg("w.night") And (h < 5 Or h = 12) Then
            h = h Mod 12 + 24            ' twelve or one at night: past midnight
        ElseIf h < 12 Then
            h = h + 12
        End If
    End If
    TMark = TimeMark(h * 60 + m, k)
End Function

' An hour without morning or afternoon: 1 to 6 is the afternoon (and 7, for an evening)
Private Function Hour1(ByVal t As Long, ByVal k As String) As Long
    Hour1 = t
    If k <> "?" Then Exit Function
    If (t \ 60 >= 1 And t \ 60 <= 6) Or (t \ 60 = 7 And late) Then Hour1 = t + 720
End Function

' What stands in place of a match. leaveIt = True: leave it as it was
Private Function Rewrite(ByVal key As String) As String
    Select Case Left$(key, 1)
    Case "n": Rewrite = PlainWords(key)
    Case "r": Rewrite = RepeatWords(key)
    Case "d": Rewrite = DateWords(key)
    Case "t": Rewrite = TimeWords(key)
    Case "b": Rewrite = BoundWords(key)
    Case Else: Rewrite = " "
    End Select
End Function

Private Function PlainWords(ByVal key As String) As String
    Select Case key
    Case "n1"                            ' 2:30 PM -> pm 2:30
        PlainWords = g(1) & g(4) & "m " & g(2) & IIf(g(3) = "", Msg("w.oclock"), g(3))
    Case "n2"
        PlainWords = g(1) & CStr(PieceNo("hourword", g(2)) + 1) & Msg("w.oclock")
    Case "n3"
        PlainWords = g(1) & Msg("w.nextweek")
    Case "n4"
        PlainWords = g(1) & Msg("w.tomorrow")
    Case "n5"
        PlainWords = Msg("w.until")
    Case "n6"
        PlainWords = g(1) & "@"
    Case "n7"
        PlainWords = g(1) & " @"
    Case "n8"                            ' the 5th to 7th
        PlainWords = g(1) & g(2) & Msg("w.day") & "~" & g(3) & Msg("w.day")
    Case "n9"                            ' Mondays at ten
        PlainWords = " " & Msg("w.week") & " " & g(1) & g(2)
    Case "n10"
        PlainWords = " @" & g(1)
    End Select
End Function

Private Function RepeatWords(ByVal key As String) As String
    Dim days As Long
    RepeatWords = " "
    Select Case key
    Case "r1", "r2", "r4"
        days = DaysOf(g(1))
        If days = 0 Then
            leaveIt = True
        Else
            If key = "r1" Then pRep = 4 Else pRep = 3
            pDays = days
            If g(2) = Msg("w.until") Then due = True
        End If
    Case "r3"
        pRep = 2
    Case "r5"
        pRep = 1
    Case "r6"
        If g(1) <> "" Then pRep = 3 Else pRep = 4
    Case "r7"                            ' every month: on the 5th, on the last day, on the second Tuesday
        If g(1) <> "" And (Num(g(1)) < 1 Or Num(g(1)) > 31) Then
            leaveIt = True
            Exit Function
        End If
        pRep = 5
        If g(3) <> "" Then
            pRep = 6
            ownD = 0
            ownK = NthNo(g(3))
            ownW = DowNo(g(4))
        ElseIf g(2) <> "" Then
            ownD = 31
        ElseIf g(1) <> "" Then
            ownD = Num(g(1))
        Else
            Exit Function
        End If
        RepeatWords = Mark("R", OwnDay(today)) & IIf(g(5) = Msg("w.until"), g(5), " ")
    Case "r8"
        pRep = 7
    End Select
End Function

Private Function DateWords(ByVal key As String) As String
    Dim n As Long, m As Long, k As Long
    Select Case key
    Case "d1"
        DateWords = DMark(RealDay(Num(g(1)), Num(g(2)), Num(g(3))))
    Case "d2"
        DateWords = g(1) & DMark(RealDay(2000 + Num(g(2)), Num(g(4)), Num(g(5))))
    Case "d3"
        If g(1) = "" Then
            n = Near(Num(g(2)), Num(g(3)))
        Else
            n = RealDay(Year(today) + IIf(g(1) = Msg("w.nextyear"), 1, 0), Num(g(2)), Num(g(3)))
        End If
        DateWords = DMark(n)
    Case "d4"                            ' the end of March
        n = Near(Num(g(1)), 28)
        If n > 0 Then n = MonthEnd(n)
        DateWords = DMark(n)
    Case "d5"                            ' until March = until its last day
        n = Near(Num(g(1)), 1)
        If n > 0 And g(2) = Msg("w.until") Then
            n = MonthEnd(n)
            If n < today Then n = MonthEnd(AddMonths(n, 12))
        End If
        DateWords = DMark(n) & g(2)
    Case "d6"
        m = MonthOf(g(1))
        If g(3) <> "" Then
            n = MonthEnd(m)
        ElseIf Num(g(2)) >= 1 And m + Num(g(2)) - 1 <= MonthEnd(m) Then
            n = m + Num(g(2)) - 1
        End If
        DateWords = DMark(n)
    Case "d7"
        m = MonthOf(g(1))
        If g(2) = Msg("w.from") Then
            DateWords = DMark(m) & g(2)
        Else
            DateWords = DMark(MonthEnd(m)) & Msg("w.until")
        End If
    Case "d8"                            ' the third Wednesday of January
        If g(1) <> "" Then m = Near(Num(g(1)), 1) Else m = MonthOf(g(2))
        If m > 0 Then
            n = NthOf(m, DowNo(g(4)), NthNo(g(3)))
            If n > MonthEnd(m) And g(3) = Msg("w.lastone") Then n = n - 7
            If n > MonthEnd(m) Then n = 0
        End If
        DateWords = DMark(n)
    Case "d9", "d10", "d11"
        DateWords = g(1) & DMark(Near(Num(g(2)), Num(g(3))))
    Case "d12"
        DateWords = g(1) & DMark(Near(Num(g(3)), Num(g(4))))
    Case "d13"                           ' the weekday after a date is dropped when it is right
        DateWords = g(1)
        leaveIt = (DowNo(g(3) & g(4)) <> DowOf(CLng(g(2))))
    Case "d14"
        Select Case PieceNo("dayword", was)
        Case 0, 1, 2: n = 2
        Case 3: n = 3
        Case 4, 5: n = 0
        Case 6, 7, 8: n = 1
        Case 9: n = -1
        Case Else: n = -2
        End Select
        DateWords = DMark(today + n)
    Case "d15"
        k = HanNo(g(1))
        If g(3) <> "" Then
            n = today + SpanNo(g(3))
        ElseIf k = 0 Then
            n = 0
        ElseIf g(2) = Msg("w.workday") Then
            n = Workday(today, k)
        ElseIf InStr(g(2), Msg("w.wk")) > 0 Then
            n = today + k * 7
        ElseIf g(2) = Msg("w.day") Then
            n = today + k
        Else
            n = AddMonths(today, k)
        End If
        DateWords = DMark(n)
    Case "d16"
        m = monday + WeekWord(g(1)) * 7
        DateWords = Mark("D", m + (DowNo(g(2)) + 6) Mod 7)
        If g(3) <> "" Then DateWords = DateWords & "~" & Mark("D", m + (DowNo(g(3)) + 6) Mod 7)
    Case "d17"
        DateWords = " " & Mark("D", monday + WeekWord(g(1)) * 7 + 5) & " "
    Case "d18"
        m = monday + WeekWord(g(1)) * 7
        DateWords = Mark("D", m) & "~" & Mark("D", m + 4)
    Case "d19"
        DateWords = Mark("D", monday + WeekWord(g(1)) * 7 + 4) & Msg("w.until")
    Case "d20"
        If g(1) <> "" Then n = monday + WeekWord(g(1)) * 7 Else n = today
        DateWords = Mark("D", n)
    Case "d21"
        DateWords = g(1) & Mark("D", MonthEnd(today))
    Case "d22"
        DateWords = g(1) & Mark("D", DayNo(Year(today), 12, 31))
    Case "d23"
        n = NextDow(g(2))
        DateWords = g(1) & Mark("D", n) & "~" & Mark("D", n + (DowNo(g(3)) - DowNo(g(2)) + 7) Mod 7)
    Case "d24"
        bare = True
        DateWords = Mark("D", NextDow(g(1)))
    Case "d25"
        DateWords = mk1 & "S" & g(2) & g(3) & mk2
    Case "d26"
        DateWords = g(1) & Mark("S", HanNo(g(2)) * 7)
    Case "d27"
        DateWords = g(1) & Mark("S", SpanNo(g(2)))
    Case "d28"                           ' 1/5 to 7
        m = CLng(g(2))
        n = RealDay(Year(m), Month(m), Num(g(3)))
        If n > 0 And n < m Then n = AddMonths(n, 1)
        DateWords = g(1) & DMark(n)
    Case "d29"                           ' the 15th
        k = Num(g(3))
        If g(1) <> "" Or g(2) = Msg("w.month") Or k < 1 Or k > 31 Then
            leaveIt = True
            Exit Function
        End If
        loose = True
        m = MonthStart(today)
        Do While DaysIn(Year(m), Month(m)) < k Or m + k - 1 < today
            m = AddMonths(m, 1)
        Loop
        DateWords = g(2) & DMark(m + k - 1)
    End Select
End Function

Private Function TimeWords(ByVal key As String) As String
    Dim t As Long
    Select Case key
    Case "t1"                            ' by noon, before going home
        If g(1) = Msg("am") Or g(2) = Msg("w.lunch") Then t = 720 Else t = workEnd
        TimeWords = TimeMark(t, "=") & Msg("w.until")
    Case "t2"
        whole = True
        TimeWords = " "
    Case "t3"                            ' two hours from now
        If g(1) <> "" Then t = NowMin() + Num(g(1)) * 60 Else t = NowMin() + Num(g(2))
        TimeWords = Mark("D", today + t \ 1440) & " " & TimeMark(((t Mod 1440 + 4) \ 5) * 5, "=")
    Case "t4"
        If g(4) <> "" Then
            t = HanNo(g(4)) * 60
        ElseIf Val(g(1)) > 9000 Then
            t = 540000 + Num(g(2))
        Else
            t = CLng(Int(Val(g(1)) * 60 + 0.5)) + Num(g(2))
        End If
        If g(3) <> "" Or g(5) <> "" Then t = t + 30
        TimeWords = Mark("L", t)
    Case "t5"
        TimeWords = " " & TMark(g(1), Num(g(2)), Num(g(3)), g(2))
    Case "t6"
        If g(5) = Msg("w.half") Then t = 30 Else t = Num(g(6))
        TimeWords = " " & TMark(g(1), Num(g(2)), 0, "") & "~" & TMark(g(3), Num(g(4)), t, "")
    Case "t7"
        If g(4) <> "" Then t = 30 Else t = Num(g(3))
        TimeWords = " " & TMark(g(1), Num(g(2)), t, "")
    Case "t8"
        TimeWords = g(1) & TMark("", Num(g(2)), 0, "")
    Case "t9"
        TimeWords = g(1) & TMark(g(2), Num(g(3)), 0, "") & "~"
    Case "t10"
        TimeWords = TimeMark(IIf(g(1) = Msg("w.noon"), 720, 1440), "=")
    Case "t11"
        TimeWords = mk1 & "L" & g(1) & mk2
    Case "t12"
        TimeWords = g(1)
    End Select
End Function

Private Function BoundWords(ByVal key As String) As String
    Dim n As Long
    Select Case key
    Case "b1"
        BoundWords = g(1) & " "
    Case "b2"                            ' before Friday, during today
        BoundWords = g(1) & Msg("w.until")
    Case "b17"
        BoundWords = g(1) & g(2) & Msg("w.until")
    Case "b16"                           ' said twice: gone. Another one: back to words
        n = CLng(g(2))
        BoundWords = " "
        Select Case g(1)
        Case "T"
            n = Hour1(n, g(3))
            If n <> tFrom And n <> tTo Then BoundWords = " " & HM(n) & g(4)
        Case "L"
            If n <> size And Not (tTo >= 0 And n = tTo - tFrom) Then BoundWords = " " & DurText(n) & g(4)
        Case "S"
            If n <> span Then BoundWords = " " & Msg("u.span", CStr(n)) & g(4)
        Case Else
            If n <> dFrom And n <> dTo And n <> since And n <> till Then BoundWords = " " & Msg("u.md", CStr(Month(n)), CStr(Day(n))) & g(4)
        End Select
    End Select
End Function

' Without empty brackets, loose signs and particles at the ends
Private Function Trimmed(ByVal s As String) As String
    s = Replace(" " & OneLine(Swapped("y1", s), 400) & " ", " ,", ",")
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
