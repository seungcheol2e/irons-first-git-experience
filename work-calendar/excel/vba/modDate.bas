Option Explicit
' Days are Excel day numbers (Long) and times are minutes from midnight (Long, -1 = none).

Public gNow As Double                    ' for tests: a fixed clock (0 = the real one)
Private mHol() As String                 ' holiday names, one place per day
Private mHolLo As Long
Private mHolHi As Long

Public Function AppNow() As Double
    If gNow > 0 Then AppNow = gNow Else AppNow = CDbl(Now)
End Function

Public Function TodayNo() As Long
    TodayNo = CLng(Int(AppNow()))
End Function

Public Function NowMin() As Long
    Dim t As Double
    t = AppNow()
    NowMin = CLng(Int((t - Int(t)) * 1440 + 0.0001))
End Function

Public Function DayNo(ByVal y As Long, ByVal m As Long, ByVal d As Long) As Long
    DayNo = CLng(DateSerial(y, m, d))
End Function

' 0 = Sunday ... 6 = Saturday
Public Function DowOf(ByVal n As Long) As Long
    DowOf = (n - 1) Mod 7
End Function

Public Function DaysIn(ByVal y As Long, ByVal m As Long) As Long
    DaysIn = Day(DateSerial(y, m + 1, 0))
End Function

' A day that does not exist becomes the last day of that month (Jan 31 + 1 month = Feb 28)
Public Function AddMonths(ByVal n As Long, ByVal k As Long) As Long
    Dim t As Long, y As Long, m As Long
    t = CLng(Year(n)) * 12 + Month(n) - 1 + k
    y = t \ 12
    m = t Mod 12 + 1
    AddMonths = DayNo(y, m, MinL(Day(n), DaysIn(y, m)))
End Function

Public Function MonthStart(ByVal n As Long) As Long
    MonthStart = n - Day(n) + 1
End Function

Public Function WeekStart(ByVal n As Long, ByVal first As Long) As Long
    WeekStart = n - (DowOf(n) - first + 7) Mod 7
End Function

' ISO 8601: weeks begin on Monday, week 1 has the first Thursday
Public Function WeekNo(ByVal n As Long) As Long
    Dim thu As Long
    thu = n - (DowOf(n) + 6) Mod 7 + 3
    WeekNo = (thu - DayNo(Year(thu), 1, 1)) \ 7 + 1
End Function

' A valid day, or 0
Public Function RealDay(ByVal y As Long, ByVal m As Long, ByVal d As Long) As Long
    If y < 1901 Or y > 2199 Or m < 1 Or m > 12 Or d < 1 Then Exit Function
    If d > DaysIn(y, m) Then Exit Function
    RealDay = DayNo(y, m, d)
End Function

Public Function Iso(ByVal n As Long) As String
    If n > 0 Then Iso = Format$(Year(n), "0000") & "-" & Format$(Month(n), "00") & "-" & Format$(Day(n), "00")
End Function

' "2026-12-30" (also 2026.12.30, 2026/12/30) -> day number, or 0
Public Function IsoNo(ByVal s As String) As Long
    Dim v As Variant
    s = Trim$(s)
    If s = "" Then Exit Function
    s = Replace(Replace(Replace(s, ".", "-"), "/", "-"), " ", "")
    v = Split(s, "-")
    If UBound(v) < 2 Then Exit Function
    If Not (IsDigits(v(0)) And IsDigits(v(1)) And IsDigits(v(2))) Then Exit Function
    If Len(v(0)) = 4 Then
        IsoNo = RealDay(CLng(v(0)), CLng(v(1)), CLng(v(2)))
    ElseIf Len(v(2)) = 4 Then
        IsoNo = RealDay(CLng(v(2)), CLng(v(0)), CLng(v(1)))
    End If
End Function

Public Function IsDigits(ByVal s As String) As Boolean
    Dim i As Long
    If Len(s) = 0 Or Len(s) > 9 Then Exit Function
    For i = 1 To Len(s)
        If Mid$(s, i, 1) < "0" Or Mid$(s, i, 1) > "9" Then Exit Function
    Next i
    IsDigits = True
End Function

Public Function HM(ByVal t As Long) As String
    If t < 0 Then Exit Function
    t = t Mod 1440
    HM = Format$(t \ 60, "00") & ":" & Format$(t Mod 60, "00")
End Function

' "9:30", "09:30:00" -> 570, or -1
Public Function MinOf(ByVal s As String) As Long
    Dim v As Variant, h As Long, m As Long
    MinOf = -1
    v = Split(Trim$(s), ":")
    If UBound(v) < 1 Or UBound(v) > 2 Then Exit Function
    If Not (IsDigits(v(0)) And IsDigits(v(1))) Then Exit Function
    h = CLng(v(0))
    m = CLng(v(1))
    If h > 24 Or m > 59 Or h * 60 + m > 1440 Then Exit Function
    MinOf = h * 60 + m
End Function

' "1 hour 30 minutes" in Korean
Public Function DurText(ByVal t As Long) As String
    Dim h As Long, m As Long, s As String
    h = t \ 60
    m = t Mod 60
    If h > 0 Then s = Msg("u.hour", CStr(h))
    If h > 0 And m > 0 Then s = s & " "
    If m > 0 Or h = 0 Then s = s & Msg("u.min", CStr(m))
    DurText = s
End Function

Public Function DowText(ByVal d As Long) As String
    DowText = Mid$(RawText("dow"), d + 1, 1)
End Function

Public Function MdText(ByVal n As Long) As String
    MdText = Msg("u.md", CStr(Month(n)), CStr(Day(n)))
End Function

Public Function MdwText(ByVal n As Long) As String
    MdwText = MdText(n) & " " & Msg("u.dow", DowText(DowOf(n)))
End Function

' How far a due day is
Public Function DueText(ByVal n As Long, ByVal ref As Long) As String
    Select Case n - ref
    Case 0: DueText = Msg("d.today")
    Case 1: DueText = Msg("d.tomorrow")
    Case Is > 1: DueText = "D-" & (n - ref)
    Case Else: DueText = Msg("d.late", CStr(ref - n))
    End Select
End Function

Public Function AwayText(ByVal n As Long, ByVal ref As Long) As String
    Select Case n - ref
    Case 0: AwayText = Msg("d.today")
    Case 1: AwayText = Msg("d.tomorrow")
    Case 2: AwayText = Msg("d.day2")
    Case -1: AwayText = Msg("d.yesterday")
    Case Is > 2: AwayText = Msg("d.after", CStr(n - ref))
    Case Else: AwayText = Msg("d.before", CStr(ref - n))
    End Select
End Function

' ---- holidays: the table is on the settings sheet, so the user can add days ----
Public Sub LoadHolidays(ByVal v As Variant)
    Dim r As Long, n As Long
    mHolLo = 0
    mHolHi = -1
    For r = 1 To UBound(v, 1)
        n = CellDay(v(r, 1))
        If n > 0 And Len(v(r, 2)) > 0 Then
            If mHolLo = 0 Or n < mHolLo Then mHolLo = n
            If n > mHolHi Then mHolHi = n
        End If
    Next r
    If mHolLo > 0 Then
        mHolLo = DayNo(Year(mHolLo), 1, 1)
        mHolHi = DayNo(Year(mHolHi), 12, 31)
        ReDim mHol(mHolLo To mHolHi)
        For r = 1 To UBound(v, 1)
            n = CellDay(v(r, 1))
            If n > 0 And Len(v(r, 2)) > 0 Then mHol(n) = OneLine(CStr(v(r, 2)), 20)
        Next r
    End If
End Sub

Public Function HolidayOf(ByVal n As Long) As String
    Dim key As String, v As Variant
    If n >= mHolLo And n <= mHolHi And mHolLo > 0 Then
        HolidayOf = mHol(n)
        Exit Function
    End If
    ' a year the table does not have: only the holidays with a fixed date
    key = Format$(Month(n), "00") & Format$(Day(n), "00")
    For Each v In Split(RawText("hol.fixed"), "|")
        If Left$(v, 4) = key Then
            HolidayOf = Mid$(v, 5)
            Exit Function
        End If
    Next v
End Function

Public Function IsOff(ByVal n As Long) As Boolean
    IsOff = (DowOf(n) = 0 Or DowOf(n) = 6)
    If Not IsOff Then IsOff = (HolidayOf(n) <> "")
End Function

Public Function IsRed(ByVal n As Long) As Boolean
    IsRed = (DowOf(n) = 0)
    If Not IsRed Then IsRed = (HolidayOf(n) <> "")
End Function

' The k-th working day after n (k = 0: n itself, or the next working day)
Public Function Workday(ByVal n As Long, ByVal k As Long) As Long
    Do While IsOff(n)
        n = n + 1
    Loop
    Do While k > 0
        n = n + 1
        Do While IsOff(n)
            n = n + 1
        Loop
        k = k - 1
    Loop
    Workday = n
End Function

' ---- what a cell holds ---- (a date, a number, or typed text)
Public Function CellDay(ByVal v As Variant) As Long
    If IsError(v) Or IsEmpty(v) Then Exit Function
    If VarType(v) = vbString Then
        If Len(v) = 5 And IsDigits(v) Then
            CellDay = CLng(v)
        Else
            CellDay = IsoNo(KorDate(CStr(v)))
        End If
    ElseIf IsNumeric(v) Or VarType(v) = vbDate Then
        If CDbl(v) >= 367 And CDbl(v) < 109575 Then CellDay = CLng(Int(CDbl(v)))
    End If
End Function

' "2026(year) 1(month) 5(day)" written with Korean words, or with a time or weekday after it -> plain digits
Private Function KorDate(ByVal s As String) As String
    Dim i As Long, c As String, t As String, gap As Boolean
    s = Trim$(s)
    For i = 1 To Len(s)
        c = Mid$(s, i, 1)
        If c >= "0" And c <= "9" Then
            If gap And t <> "" Then t = t & "-"
            gap = False
            t = t & c
        Else
            gap = True
            If CountOf(t, "-") = 2 Then Exit For
        End If
    Next i
    KorDate = t
End Function

Private Function CountOf(ByVal s As String, ByVal c As String) As Long
    CountOf = Len(s) - Len(Replace(s, c, ""))
End Function

' A time cell: 0.5, 12:00, 1230, "12:30", "PM 1:05" ... -> minutes, or -1
Public Function CellMin(ByVal v As Variant) As Long
    Dim s As String, d As Double, up As String, noon As Long
    CellMin = -1
    If IsError(v) Or IsEmpty(v) Then Exit Function
    If VarType(v) = vbString Then
        s = Trim$(v)
        If s = "" Then Exit Function
        up = UCase$(s)
        If InStr(up, "PM") > 0 Or InStr(s, Msg("pm")) > 0 Then noon = 2
        If InStr(up, "AM") > 0 Or InStr(s, Msg("am")) > 0 Then noon = 1
        s = Trim$(Replace(Replace(Replace(Replace(up, "PM", ""), "AM", ""), Msg("pm"), ""), Msg("am"), ""))
        CellMin = MinOf(s)
        If CellMin >= 0 Then
            If noon = 2 And CellMin < 720 Then CellMin = CellMin + 720
            If noon = 1 And CellMin >= 720 And CellMin < 780 Then CellMin = CellMin - 720
        ElseIf Left$(s, 2) = "0." Or Left$(s, 1) = "." Then
            If IsNumeric(s) Then CellMin = CLng(Val(s) * 1440) Mod 1440
        End If
    ElseIf IsNumeric(v) Or VarType(v) = vbDate Then
        d = CDbl(v)
        If d < 0 Then Exit Function
        If d >= 1 And d = Int(d) And d <= 2400 Then
            If d <= 24 Then
                CellMin = CLng(d) * 60
            ElseIf CLng(d) Mod 100 < 60 Then
                CellMin = (CLng(d) \ 100) * 60 + CLng(d) Mod 100
            End If
        Else
            CellMin = CLng((d - Int(d)) * 1440)
            If CellMin = 1440 Then CellMin = 0
        End If
    End If
End Function
