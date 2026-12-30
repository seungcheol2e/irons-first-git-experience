Option Explicit
' Splits what came by mail or messenger into items, line by line - with the same patterns, in the same order, as the web app (js/lines.js).
' 1) rows of a table become sentences; bullets, numbers and labels like "When:" go
' 2) a line that is only a date is the day of the lines below it: they are read as if that day were today
' 3) a line that only says when, or only where, belongs to the title nearby
' A line that says nothing about time (a greeting) is left out; whoever pasted it may still choose it.

Public Const LINES_MAX As Long = 200

Public LnN As Long                       ' how many lines were read
Public LnKind() As Long                  ' 0 nothing, 1 an item, 2 the day of the lines below, 3 a part of another line
Public LnOf() As Long                    ' of a part: the line it belongs to
Public LnDay() As Long                   ' of a day: which one
Public LnOn() As Boolean                 ' to be taken over (LnIt = what was read; the title may be empty)

Private xName() As String                ' what a line is read from: the title, if it stood in another line, ...
Private xWhen() As String                ' ... when it is (or simply the line), ...
Private xPlace() As String               ' ... and a place from another line
Private xFrom() As Long                  ' the day it is read on, 0 = today
Private xUnder() As Boolean              ' below a day
Private xAside() As Boolean              ' the head of a mail and the like
Private xTalk() As Boolean               ' somebody is speaking
Private xSure() As Boolean               ' it is known when, or that it is a to-do
Private xSaid() As Long                  ' the words before a line without a title
Private xDated() As Boolean
Private xTimed() As Boolean
Private xAgain() As Boolean

Private freeDay As Long                  ' for lines without a day
Private headDay As Long                  ' given by the last line that was only a day, 0 = none
Private lastX As Long                    ' the item just before,
Private nameX As Long                    ' a title that still has no time,
Private waitX As Long                    ' a time that still has no title,
Private saidX As Long                    ' something somebody said,
Private whereX As Long                   ' and a place that came first
Private whereText As String

Private cText As String                  ' what Clean made of a line
Private cLabel As String                 ' when, due, where, aside
Private cChat As Boolean
Private cDow As Boolean                  ' it begins with "Mon:"

Private colN As Long                     ' the columns of a table, 0 = no headings yet
Private colKind(0 To 59) As Long
Private colDay(0 To 59) As Boolean
Private above(0 To 59) As String         ' the day in a merged cell
Private cell(0 To 59) As String

' raw(1 to n) = the lines; onDay = the day for lines without one
Public Sub ReadLines(ByRef raw() As String, ByVal n As Long, ByVal onDay As Long)
    Dim i As Long, s() As String, week As Long, some As Boolean, flow As Long
    LnN = MinL(n, LINES_MAX)
    If LnN < 1 Then Exit Sub
    ReDim LnKind(1 To LnN)
    ReDim LnOf(1 To LnN)
    ReDim LnDay(1 To LnN)
    ReDim LnOn(1 To LnN)
    ClearLines LnN
    ReDim xName(1 To LnN)
    ReDim xWhen(1 To LnN)
    ReDim xPlace(1 To LnN)
    ReDim xFrom(1 To LnN)
    ReDim xUnder(1 To LnN)
    ReDim xAside(1 To LnN)
    ReDim xTalk(1 To LnN)
    ReDim xSure(1 To LnN)
    ReDim xSaid(1 To LnN)
    ReDim xDated(1 To LnN)
    ReDim xTimed(1 To LnN)
    ReDim xAgain(1 To LnN)
    ReDim s(1 To LnN)
    freeDay = onDay
    headDay = 0
    Forget
    colN = 0
    For i = 0 To 59
        colDay(i) = (i = 0)
        above(i) = ""
    Next i
    For i = 1 To LnN
        s(i) = Flat(raw(i))
        If RxTest("rx.l.dow2", Bare(Trim$(Tidied(s(i))))) Then week = week + 1
    Next i
    For i = 1 To LnN
        Clean s(i), week > 1
        If cText <> "" Then Sort1 i, some, flow
    Next i
    For i = 1 To LnN                     ' no title anywhere: what was said just before
        If LnKind(i) = 1 And xSaid(i) > 0 Then
            If LnIt(i).title = "" Then JoinName i, xWhen(xSaid(i)), xSaid(i)
        End If
    Next i
    For i = 1 To LnN
        If LnKind(i) = 1 And LnIt(i).title <> "" Then LnOn(i) = (xSure(i) Or (Not xTalk(i) And (xUnder(i) Or Not some)))
    Next i
End Sub

Private Sub Forget()
    lastX = 0
    nameX = 0
    waitX = 0
    saidX = 0
    whereX = 0
End Sub

' What line i is. some: there is a line that says when; flow: the day of the last line that began with a weekday
Private Sub Sort1(ByVal i As Long, ByRef some As Boolean, ByRef flow As Long)
    Dim x As Long, timed As Boolean, y As String, label As String, note As Boolean, days As Boolean
    label = cLabel
    If label = "where" Then
        x = nameX
        If lastX > 0 Then
            If LnIt(lastX).place = "" Then x = lastX
        End If
        If x > 0 Then
            If LnIt(x).place <> "" Then x = 0
        End If
        If x > 0 Then
            JoinPlace x, cText, i
        Else
            whereX = i
            whereText = cText
        End If
        Exit Sub
    End If
    xWhen(i) = cText
    xFrom(i) = headDay
    If cDow And headDay = 0 Then xFrom(i) = flow
    xUnder(i) = (headDay > 0)
    xAside(i) = (label = "aside")
    xTalk(i) = (cChat Or xAside(i))
    If Not xTalk(i) Then xTalk(i) = RxTest("rx.l.talk", cText)
    If RxFind("rx.l.month", cText, 1) Then              ' "main dates in January"
        some = True
        y = RxG(1)
        xWhen(i) = Msg("u.md", RxG(2), "1")
        If y <> "" Then xWhen(i) = Msg("u.year", y) & " " & xWhen(i)
        Look i
        If xDated(i) Then
            Head i, LnIt(i).d1
            Exit Sub
        End If
        xWhen(i) = cText
    End If
    Look i
    timed = (xDated(i) Or xTimed(i) Or xAgain(i))
    If timed And label = "due" And Not LnIt(i).todo Then
        xWhen(i) = cText & Msg("w.until")
        Look i
    End If
    If timed Then
        some = True
        xSure(i) = True
        If cDow And headDay = 0 Then flow = LnIt(i).d1
        If label = "" And xDated(i) And Not xTimed(i) And Not xAgain(i) And LnIt(i).place = "" Then
            days = (LnIt(i).title = "")
            If Not days Then
                If RxTest("rx.l.about", LnIt(i).title) Then
                    Head i, LnIt(i).d1
                    Exit Sub
                End If
            Else                         ' only a day; when it is several days, the title may come right below
                xFrom(i) = 0
                days = (LnIt(i).d2 <> LnIt(i).d1)
                Head i, LnIt(i).d1
                If days Then waitX = i
                Exit Sub
            End If
        End If
        If LnIt(i).title = "" Or (label <> "" And nameX > 0) Then        ' only when
            If nameX > 0 Then
                x = nameX
                xName(x) = xWhen(x)
                xSure(x) = True
                xWhen(x) = cText
                If label = "due" Then xWhen(x) = cText & Msg("w.until")
                Part x, i
                Look x
                PutItem x
                waitX = 0
            Else
                LnKind(i) = 1
                xSaid(i) = saidX
                PutItem i
                waitX = i
            End If
            Exit Sub
        End If
    End If
    note = RxTest("rx.l.note", cText)
    If timed Or (LnIt(i).todo And Not xTalk(i)) Then
        LnKind(i) = 1
        xSure(i) = True
        waitX = 0
        PutItem i
    ElseIf waitX > 0 And Not xTalk(i) And Not note Then
        x = waitX
        LnKind(x) = 1
        JoinName x, cText, i
        PutItem x
        waitX = 0
    Else
        LnKind(i) = 1
        If Not xTalk(i) And Not note Then
            nameX = i
        ElseIf Not cChat And label = "" Then
            If Not RxTest("rx.l.hello", cText) Then saidX = i
        End If
    End If
End Sub

' Line i is a day for the lines below
Private Sub Head(ByVal i As Long, ByVal n As Long)
    LnKind(i) = 2
    LnDay(i) = n
    headDay = n
    Forget
End Sub

' An item of which the time is known
Private Sub PutItem(ByVal x As Long)
    lastX = x
    nameX = 0
    saidX = 0
    If whereX > 0 And LnIt(x).place = "" Then JoinPlace x, whereText, whereX
    whereX = 0
End Sub

' Line i belongs to item x
Private Sub Part(ByVal x As Long, ByVal i As Long)
    LnKind(i) = 3
    LnOf(i) = x
End Sub

Private Sub JoinPlace(ByVal x As Long, ByVal s As String, ByVal i As Long)
    xPlace(x) = s
    Part x, i
    Look x
End Sub

Private Sub JoinName(ByVal x As Long, ByVal s As String, ByVal i As Long)
    xName(x) = s
    Part x, i
    Look x
End Sub

' Reads what is known of item x
Private Sub Look(ByVal x As Long)
    Dim s As String, n As Long
    n = xFrom(x)
    If n = 0 Then n = freeDay
    If Not xAside(x) Then s = Trim$(xName(x) & " " & xWhen(x))
    ReadLine s, n, gWork1, gWork2, xFrom(x)
    xDated(x) = PHasDate
    xTimed(x) = PHasTime
    xAgain(x) = PHasRepeat
    s = It(READ1).title
    If xAside(x) Then
        s = Left$(xWhen(x), 100)
    ElseIf RxFind("rx.l.ending", s, 1) Then              ' "there will be a meeting" -> "meeting"
        s = Left$(s, RxAt - 1) & RxG(1)
    End If
    It(READ1).title = s
    If It(READ1).place = "" Then It(READ1).place = Left$(xPlace(x), 80)
    CopyRecord It(READ1), LnIt(x)
End Sub

' ---- one line without its trimmings -> cText, cLabel, cChat, cDow
Private Sub Clean(ByVal s As String, ByVal week As Boolean)
    Dim k As Long, t As String
    cLabel = ""
    cDow = False
    s = Trim$(Tidied(s))
    cChat = Drop("chat", s)
    s = Bare(s)
    Drop "count", s
    s = Bare(s)
    If RxFind("rx.l.wrap", s, 1) Then
        For k = 1 To 6
            If RxG(k) <> "" Then t = RxG(k)
        Next k
        s = Bare(t)
    End If
    If RxTest("rx.l.aside", s) Then
        cLabel = "aside"
    ElseIf Drop("when", s) Then
        cLabel = "when"
    ElseIf Drop("duel", s) Then
        cLabel = "due"
    ElseIf Drop("where", s) Then
        cLabel = "where"
    Else
        If RxTest("rx.l.spot", s) Then
            If Not RxTest("rx.l.nospot", s) Then cLabel = "where"
        End If
        If cLabel = "" Then Drop "name", s
    End If
    If cLabel = "" Then
        cDow = RxFind("rx.l.dow", s, 1)
        If Not cDow And week Then cDow = RxFind("rx.l.dow2", s, 1)
        If cDow Then s = Msg("u.dow", RxG(1)) & " " & Mid$(s, RxEnd)
    End If
    cText = Left$(Trim$(s), 300)
End Sub

' Takes what the pattern finds off the beginning of s
Private Function Drop(ByVal key As String, ByRef s As String) As Boolean
    Drop = RxFind("rx.l." & key, s, 1)
    If Drop Then s = Mid$(s, RxEnd)
End Function

' Without bullets and little pictures in front, and dashes behind
Private Function Bare(ByVal s As String) As String
    Dim a As Long, b As Long
    a = 1
    b = Len(s)
    Do While a <= b
        If Not IsSymbol(Mid$(s, a, 1)) Then Exit Do
        a = a + 1
    Loop
    Do While b >= a
        If InStr(" -=*", Mid$(s, b, 1)) = 0 Then Exit Do
        b = b - 1
    Loop
    Bare = Mid$(s, a, b - a + 1)
End Function

Private Function IsSymbol(ByVal c As String) As Boolean
    Dim k As Long
    k = AscW(c)
    If k < 0 Then k = k + 65536
    IsSymbol = (k = 32 Or InStr(RawText("l.marks"), c) > 0)
    If k >= 9312 And k <= 9331 Then IsSymbol = True      ' numbers in circles
    If k >= 9728 And k <= 10175 Then IsSymbol = True     ' ticks, stars, arrows
    If k >= 55296 And k <= 57343 Then IsSymbol = True    ' emoji
    If (k >= 8203 And k <= 8205) Or k = 8288 Or k = 65039 Then IsSymbol = True
End Function

' ---- a row of a table -> a sentence ---- The first row may say what stands where ("date, time, what, where").
' An empty day is the one above it
Private Function Flat(ByVal s As String) As String
    Dim v As Variant, c As Long, n As Long, most As Long, k As Long, t As String, whenText As String, name As String, place As String, heads As Boolean, dated As Boolean
    Flat = s
    If InStr(s, vbTab) = 0 And InStr(s, RawText("l.bar")) = 0 Then Exit Function
    v = Split(Replace(s, RawText("l.bar"), vbTab), vbTab)
    most = MinL(UBound(v), 59)
    For c = 0 To most
        cell(c) = Trim$(Tidied(CStr(v(c))))
        If cell(c) <> "" Then n = c + 1
    Next c
    If n < 2 Then Exit Function
    Flat = ""
    heads = True
    For c = 0 To most
        k = HeadOf(cell(c))
        If k < 0 Then heads = False
        If k = 0 Or k = 2 Then dated = True
    Next c
    If heads And dated Then
        colN = most + 1
        For c = 0 To 59
            colKind(c) = 0
            colDay(c) = False
            above(c) = ""
            If c <= most Then
                colKind(c) = HeadOf(cell(c))
                colDay(c) = RxTest("rx.l.daycol", cell(c))
            End If
        Next c
        Exit Function
    End If
    For c = 0 To most
        t = cell(c)
        k = 0
        If colN > 0 Then
            k = colKind(c)
        ElseIf c = most And c = n - 1 Then
            If RxTest("rx.l.spot", t) Then k = 4
        End If
        If colDay(c) Then
            If t = "" Then t = above(c) Else above(c) = t
        End If
        If t <> "" And k <> 5 Then
            If RxTest("rx.l.one", t) Then t = "(" & t & ")"
            Select Case k
            Case 1: whenText = whenText & " ~" & t
            Case 2: whenText = whenText & " " & t & Msg("w.until")
            Case 3: name = name & " " & t
            Case 4: place = " @" & Replace(t, ",", " ")
            Case Else: whenText = whenText & " " & t
            End Select
        End If
    Next c
    Flat = Trim$(whenText & name & place)
End Function

' What a column holds, by its heading: 0 when, 1 the end, 2 due, 3 what, 4 where, 5 nothing we need; -1: this is no heading
Private Function HeadOf(ByVal s As String) As Long
    Dim k As Long
    HeadOf = -1
    If s = "" Then HeadOf = 5
    For k = 5 To 0 Step -1
        If RxTest("rx.l.col" & k, s) Then HeadOf = k
    Next k
End Function
