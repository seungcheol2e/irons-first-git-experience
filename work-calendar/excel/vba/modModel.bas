Option Explicit
' The schedule: one record per item, how repeats unfold, where things go on the screen, and how changes are made.
' Slots 1 to ItN hold the items; slots -9 to 0 are working space (the form, the sentence reader, ...).
' Records are always copied field by field.

Public Type TItem
    id As String
    todo As Boolean
    title As String
    cat As String                        ' key of a category
    allDay As Boolean
    d1 As Long                           ' first day (for a to-do: the day it is due)
    t1 As Long                           ' start in minutes, -1 = none
    d2 As Long                           ' last day
    t2 As Long                           ' end in minutes, -1 = none
    rep As Long                          ' 0 no, 1 daily, 2 working days, 3 weekly, 4 every two weeks, 5 monthly, 6 n-th weekday, 7 yearly
    days As Long                         ' weekdays as bits (Sunday = 1, Monday = 2, Tuesday = 4 ...)
    till As Long                         ' last day of the repeat, 0 = goes on
    skip As String                       ' days taken out of a repeat: " 46386 46393 "
    done As String                       ' days on which the to-do was done, the same way
    place As String
    memo As String
    stamp As Double                      ' when it was last changed
    row As Long                          ' its row on the data sheet (also the order in which items were made)
End Type

Public Type TOcc                         ' an item on a certain day
    i As Long                            ' the item
    s As Long                            ' first and last day
    e As Long
    sm As Long                           ' start and end minute
    em As Long
    allDay As Boolean
    todo As Boolean
    done As Boolean
    bar As Boolean                       ' drawn as a bar: all day, or 24 hours and more
End Type

Public Type TLane                        ' a place in one row of the calendar
    o As Long
    a As Long                            ' first and last column, from 0
    b As Long
    lane As Long
    head As Boolean                      ' begins / ends in this row
    tail As Boolean
End Type

Public Type TSeg                         ' a place in one day of the timetable
    o As Long
    a As Long                            ' minutes
    b As Long
    col As Long
    cols As Long
    wide As Long
End Type

Public It() As TItem
Public ItN As Long
Public Oc() As TOcc
Public OcN As Long
Public La() As TLane
Public LaN As Long
Public Seg() As TSeg
Public SegN As Long
Public Old() As TItem                    ' items as they were before the last change
Public OldN As Long
Public LnIt() As TItem                   ' items read from several lines, see modLines
Public Nx() As Long                      ' days found by Starts
Public NxN As Long

Public CatN As Long
Public CatId(1 To 12) As String
Public CatName(1 To 12) As String
Public CatRgb(1 To 12) As Long

Private Tm() As TOcc
Private kA() As Double                   ' sort keys of Tm
Private kB() As Double

Public Const FORM As Long = -1           ' working slots
Public Const READ1 As Long = -2
Public Const OLD1 As Long = -3

Public Sub ClearItems()
    ReDim It(-9 To 200)
    ItN = 0
End Sub

Public Sub ClearLines(ByVal n As Long)
    ReDim LnIt(1 To n)
End Sub

Public Function NewSlot() As Long
    If ItN + 1 > UBound(It) Then
        ReDim Preserve It(-9 To ItN + 200)
    End If
    ItN = ItN + 1
    Blank ItN
    NewSlot = ItN
End Function

Public Sub Blank(ByVal i As Long)
    It(i).id = ""
    It(i).todo = False
    It(i).title = ""
    It(i).cat = "etc"
    It(i).allDay = True
    It(i).d1 = 0
    It(i).t1 = -1
    It(i).d2 = 0
    It(i).t2 = -1
    It(i).rep = 0
    It(i).days = 0
    It(i).till = 0
    It(i).skip = ""
    It(i).done = ""
    It(i).place = ""
    It(i).memo = ""
    It(i).stamp = 0
    It(i).row = 0
End Sub

' Everything but the id and the row
Public Sub Fill(ByVal src As Long, ByVal dst As Long)
    CopyRecord It(src), It(dst)
End Sub

Public Sub CopyItem(ByVal src As Long, ByVal dst As Long)
    CopyRecord It(src), It(dst)
    It(dst).id = It(src).id
    It(dst).row = It(src).row
End Sub

Public Sub CopyRecord(ByRef a As TItem, ByRef b As TItem)
    b.todo = a.todo
    b.title = a.title
    b.cat = a.cat
    b.allDay = a.allDay
    b.d1 = a.d1
    b.t1 = a.t1
    b.d2 = a.d2
    b.t2 = a.t2
    b.rep = a.rep
    b.days = a.days
    b.till = a.till
    b.skip = a.skip
    b.done = a.done
    b.place = a.place
    b.memo = a.memo
    b.stamp = a.stamp
End Sub

' ---- copies for undo ----
Public Sub KeepOld(ByVal i As Long)
    If OldN = 0 Then
        ReDim Old(1 To 20)
    ElseIf OldN = UBound(Old) Then
        ReDim Preserve Old(1 To OldN * 2)
    End If
    OldN = OldN + 1
    CopyRecord It(i), Old(OldN)
    Old(OldN).id = It(i).id
    Old(OldN).row = It(i).row
End Sub

Public Sub BackOld(ByVal k As Long, ByVal i As Long)
    CopyRecord Old(k), It(i)
    It(i).id = Old(k).id
End Sub

Public Function FindId(ByVal id As String) As Long
    Dim i As Long
    For i = 1 To ItN
        If It(i).id = id Then
            FindId = i
            Exit Function
        End If
    Next i
End Function

Public Function NewId() As String
    Static last As Double
    Dim t As Double
    t = Int(CDbl(Now) * 86400#) * 16
    If t <= last Then t = last + 1
    last = t
    NewId = "x" & Base36(t) & Base36(Int(Rnd * 1679616#) + 46656#)
End Function

Private Function Base36(ByVal n As Double) As String
    Dim q As Double
    Do
        q = Int(n / 36)
        Base36 = Mid$("0123456789abcdefghijklmnopqrstuvwxyz", CLng(n - q * 36) + 1, 1) & Base36
        n = q
    Loop While n > 0
End Function

Private Function GoodId(ByVal s As String) As Boolean
    Dim i As Long, c As String
    If Len(s) = 0 Or Len(s) > 40 Then Exit Function
    For i = 1 To Len(s)
        c = LCase$(Mid$(s, i, 1))
        If Not ((c >= "a" And c <= "z") Or (c >= "0" And c <= "9") Or c = "_" Or c = "-") Then Exit Function
    Next i
    GoodId = True
End Function

Public Function Bit(ByVal d As Long) As Long
    Bit = CLng(2 ^ d)
End Function

Public Function HasBit(ByVal days As Long, ByVal d As Long) As Boolean
    HasBit = ((days \ Bit(d)) Mod 2 = 1)
End Function

' ---- lists of days: " 46386 46393 " ----
Public Function HasDay(ByVal list As String, ByVal n As Long) As Boolean
    HasDay = (InStr(list, " " & CStr(n) & " ") > 0)
End Function

' In order, each day once
Public Function DayList(ByVal list As String) As String
    Dim v As Variant, n() As Long, k As Long, i As Long, j As Long, x As Long, out As String
    list = OneLine(list, 32000)
    If list = "" Then Exit Function
    v = Split(list, " ")
    ReDim n(0 To UBound(v))
    For i = 0 To UBound(v)
        If IsDigits(v(i)) Then
            x = CLng(v(i))
            j = k
            Do While j > 0
                If n(j - 1) <= x Then Exit Do
                n(j) = n(j - 1)
                j = j - 1
            Loop
            n(j) = x
            k = k + 1
        End If
    Next i
    For i = 0 To k - 1
        If i = 0 Then
            out = " " & CStr(n(i)) & " "
        ElseIf n(i) <> n(i - 1) Then
            out = out & CStr(n(i)) & " "
        End If
    Next i
    DayList = out
End Function

' The days lo to hi of a list, moved by some days
Private Function PartOf(ByVal list As String, ByVal lo As Long, ByVal hi As Long, ByVal shift As Long) As String
    Dim v As Variant, i As Long, x As Long
    If list = "" Then Exit Function
    v = Split(Trim$(list), " ")
    For i = 0 To UBound(v)
        x = CLng(v(i))
        If x >= lo And x <= hi Then PartOf = PartOf & " " & CStr(x + shift)
    Next i
    If PartOf <> "" Then PartOf = PartOf & " "
End Function

' ---- wherever it came from (a sheet, a file, the form): make it a proper item ---- False: it has no day
Public Function Normalize(ByVal i As Long) As Boolean
    Dim s As Long, e As Long, sm As Long, em As Long, c As String
    s = It(i).d1
    If s <= 0 Then Exit Function
    If Not GoodId(It(i).id) Then It(i).id = NewId()
    e = It(i).d2
    sm = It(i).t1
    em = It(i).t2
    It(i).title = OneLine(It(i).title, 100)
    It(i).place = OneLine(It(i).place, 80)
    c = Left$(Replace(Replace(It(i).memo, vbCrLf, vbLf), vbCr, vbLf), 2000)
    Do While Right$(c, 1) = " " Or Right$(c, 1) = vbLf Or Right$(c, 1) = vbTab
        c = Left$(c, Len(c) - 1)
    Loop
    It(i).memo = c
    If It(i).cat = "" Then It(i).cat = "etc"
    If It(i).todo Then
        It(i).allDay = (sm < 0 Or sm >= 1440)
        If It(i).allDay Then It(i).t1 = -1
        It(i).t2 = -1
        It(i).d2 = s
    Else
        If sm < 0 Or sm >= 1440 Then It(i).allDay = True
        If e < s Then e = s
        If e - s > 366 Then e = s + 366
        If It(i).allDay Then
            It(i).t1 = -1
            It(i).t2 = -1
        Else
            If em < 0 Then em = MinL(sm + 60, 1440)
            If e = s And em = 0 And sm > 0 Then em = 1440        ' 22:00 - 00:00 = until midnight of that day
            If e = s And em <= sm Then em = MinL(sm + 30, 1440)
            If em >= 1440 Then
                e = e + 1
                em = 0
            End If
            It(i).t2 = em
        End If
        It(i).d2 = e
    End If
    If It(i).rep < 0 Or It(i).rep > 7 Then It(i).rep = 0
    If It(i).rep = 3 Or It(i).rep = 4 Then
        It(i).days = It(i).days Mod 128
        If It(i).days <= 0 Then It(i).days = Bit(DowOf(s))
    Else
        It(i).days = 0
    End If
    If It(i).rep > 0 Then
        If It(i).till < s Then It(i).till = 0
        It(i).skip = DayList(It(i).skip)
    Else
        It(i).till = 0
        It(i).skip = ""
    End If
    If It(i).todo Then It(i).done = DayList(It(i).done) Else It(i).done = ""
    Normalize = True
End Function

' ---- repeats ---- the days from lo to hi on which item i begins -> Nx(1 to NxN), in order
Public Sub Starts(ByVal i As Long, ByVal lo As Long, ByVal hi As Long)
    Dim s As Long, n As Long, k As Long, w As Long, span As Long, first As Long
    NxN = 0
    s = It(i).d1
    If It(i).till > 0 And It(i).till < hi Then hi = It(i).till
    If lo < s Then lo = s
    If lo > hi Then Exit Sub
    Select Case It(i).rep
    Case 0
        AddStart i, s, lo, hi
    Case 1, 2
        For n = lo To hi
            If It(i).rep = 1 Then
                AddStart i, n, lo, hi
            ElseIf Not IsOff(n) Then
                AddStart i, n, lo, hi
            End If
        Next n
    Case 3, 4
        If It(i).rep = 4 Then span = 14 Else span = 7
        n = WeekStart(s, 1)
        If lo > n Then n = n + ((lo - n) \ span) * span
        Do While n <= hi
            For w = 0 To 6
                If HasBit(It(i).days, (w + 1) Mod 7) Then AddStart i, n + w, lo, hi
            Next w
            n = n + span
        Loop
    Case Else
        If It(i).rep = 7 Then span = 12 Else span = 1
        first = (CLng(Year(lo) - Year(s)) * 12 + Month(lo) - Month(s)) \ span - 1
        If first < 0 Then first = 0
        For k = first To first + 2400
            If It(i).rep = 6 Then n = NthDay(s, k) Else n = AddMonths(s, k * span)
            If n > hi Then Exit For
            AddStart i, n, lo, hi
        Next k
    End Select
End Sub

Private Sub AddStart(ByVal i As Long, ByVal n As Long, ByVal lo As Long, ByVal hi As Long)
    If n < lo Or n > hi Then Exit Sub
    If It(i).skip <> "" Then
        If HasDay(It(i).skip, n) Then Exit Sub
    End If
    If NxN = 0 Then
        ReDim Nx(1 To 40)
    ElseIf NxN = UBound(Nx) Then
        ReDim Preserve Nx(1 To NxN * 2)
    End If
    NxN = NxN + 1
    Nx(NxN) = n
End Sub

' The n-th weekday of a month; the fifth means the last one
Private Function NthDay(ByVal s As Long, ByVal months As Long) As Long
    Dim first As Long, n As Long
    first = AddMonths(MonthStart(s), months)
    n = first + (DowOf(s) - DowOf(first) + 7) Mod 7 + ((Day(s) + 6) \ 7 - 1) * 7
    Do While n > first + DaysIn(Year(first), Month(first)) - 1
        n = n - 7
    Loop
    NthDay = n
End Function

' Everything that touches the days lo to hi -> Oc(1 to OcN), in the order of a day:
' bars, to-dos without a time, then by time. kind 1: only to-dos
Public Sub Unfold(ByVal lo As Long, ByVal hi As Long, ByVal kind As Long)
    Dim i As Long, k As Long, n As Long, span As Long, sm As Long, em As Long, look As Boolean
    ReDim Tm(1 To 100)
    n = 0
    For i = 1 To ItN
        look = (It(i).d1 <= hi)
        If kind = 1 And Not It(i).todo Then look = False
        If look And It(i).rep = 0 Then look = (It(i).d2 >= lo)
        If look Then
            span = It(i).d2 - It(i).d1
            If It(i).allDay Then
                sm = 0
                em = 1440
            Else
                sm = It(i).t1
                If It(i).todo Then em = sm Else em = It(i).t2
                If Not It(i).todo And em = 0 And span > 0 Then   ' ends at midnight: belongs to the day before
                    span = span - 1
                    em = 1440
                End If
            End If
            Starts i, lo - span, hi
            For k = 1 To NxN
                n = n + 1
                If n > UBound(Tm) Then
                    ReDim Preserve Tm(1 To n * 2)
                End If
                Tm(n).i = i
                Tm(n).s = Nx(k)
                Tm(n).e = Nx(k) + span
                Tm(n).sm = sm
                Tm(n).em = em
                Tm(n).allDay = It(i).allDay
                Tm(n).todo = It(i).todo
                Tm(n).done = IsDone(i, Nx(k))
                Tm(n).bar = False
                If Not It(i).todo Then Tm(n).bar = (It(i).allDay Or span * 1440 + em - sm >= 1440)
            Next k
        End If
    Next i
    SortOccs n
End Sub

Private Sub SortOccs(ByVal n As Long)
    Dim ix() As Long, i As Long, k As Long
    OcN = n
    ReDim Oc(1 To MaxL(n, 1))
    If n = 0 Then Exit Sub
    ReDim kA(1 To n)
    ReDim kB(1 To n)
    For i = 1 To n
        If Tm(i).bar Then
            kA(i) = CDbl(Tm(i).s) * 10000000# + CDbl(999 - (Tm(i).e - Tm(i).s)) * 10000# + Tm(i).sm
        ElseIf Tm(i).todo And Tm(i).allDay Then
            kA(i) = 10000000000000# + CDbl(Tm(i).s)
        Else
            kA(i) = 20000000000000# + CDbl(Tm(i).sm) * 1000000# + CDbl(Tm(i).s)
        End If
        kB(i) = CDbl(9999 - Tm(i).em) * 10000000# + CDbl(It(Tm(i).i).row)
    Next i
    SortIndex kA, kB, ix, n
    For k = 1 To n
        i = ix(k)
        Oc(k).i = Tm(i).i
        Oc(k).s = Tm(i).s
        Oc(k).e = Tm(i).e
        Oc(k).sm = Tm(i).sm
        Oc(k).em = Tm(i).em
        Oc(k).allDay = Tm(i).allDay
        Oc(k).todo = Tm(i).todo
        Oc(k).done = Tm(i).done
        Oc(k).bar = Tm(i).bar
    Next k
End Sub

' ix(1 to n) = the numbers 1 to n in the order of the keys a, then b (merge sort, from the bottom up)
Public Sub SortIndex(ByRef a() As Double, ByRef b() As Double, ByRef ix() As Long, ByVal n As Long)
    Dim tmp() As Long, i As Long, j As Long, k As Long, w As Long, lo As Long, md As Long, hi As Long, left1 As Boolean
    ReDim ix(1 To MaxL(n, 1))
    ReDim tmp(1 To MaxL(n, 1))
    For i = 1 To n
        ix(i) = i
    Next i
    w = 1
    Do While w < n
        lo = 1
        Do While lo <= n
            md = MinL(lo + w - 1, n)
            hi = MinL(lo + 2 * w - 1, n)
            i = lo
            j = md + 1
            For k = lo To hi
                If i > md Then
                    left1 = False
                ElseIf j > hi Then
                    left1 = True
                ElseIf a(ix(i)) <> a(ix(j)) Then
                    left1 = (a(ix(i)) < a(ix(j)))
                Else
                    left1 = (b(ix(i)) <= b(ix(j)))
                End If
                If left1 Then
                    tmp(k) = ix(i)
                    i = i + 1
                Else
                    tmp(k) = ix(j)
                    j = j + 1
                End If
            Next k
            lo = lo + 2 * w
        Loop
        For k = 1 To n
            ix(k) = tmp(k)
        Next k
        w = w * 2
    Loop
End Sub

' Is it shown on day n? Something that runs past midnight only on the day it begins
Public Function OnDay(ByVal k As Long, ByVal n As Long) As Boolean
    If Oc(k).bar Then
        OnDay = (Oc(k).s <= n And Oc(k).e >= n)
    Else
        OnDay = (Oc(k).s = n)
    End If
End Function

Public Function IsDone(ByVal i As Long, ByVal onDay As Long) As Boolean
    If Not It(i).todo Or It(i).done = "" Then Exit Function
    If It(i).rep = 0 Then IsDone = True Else IsDone = HasDay(It(i).done, onDay)
End Function

' ---- places ---- one row of the calendar: ws and the days after it. kind 0: everything, 1: only bars and to-dos
Public Sub LanesFor(ByVal ws As Long, ByVal size As Long, ByVal kind As Long)
    Dim k As Long, a As Long, b As Long, e As Long, lane As Long, mask As Long, busy() As Long
    ReDim busy(0 To MaxL(OcN, 1))
    ReDim La(1 To MaxL(OcN, 1))
    LaN = 0
    For k = 1 To OcN
        If kind = 0 Or Oc(k).bar Or Oc(k).todo Then
            If Oc(k).bar Then e = Oc(k).e Else e = Oc(k).s
            If e >= ws And Oc(k).s < ws + size Then
                a = MaxL(Oc(k).s, ws) - ws
                b = MinL(e, ws + size - 1) - ws
                mask = Bit(b + 1) - Bit(a)
                lane = 0
                Do While (busy(lane) And mask) <> 0
                    lane = lane + 1
                Loop
                busy(lane) = busy(lane) Or mask
                LaN = LaN + 1
                La(LaN).o = k
                La(LaN).a = a
                La(LaN).b = b
                La(LaN).lane = lane
                La(LaN).head = (Oc(k).s >= ws)
                La(LaN).tail = (Not Oc(k).bar Or Oc(k).e < ws + size)
            End If
        End If
    Next k
End Sub

' One day of the timetable: things at the same time stand side by side -> Seg(1 to SegN)
Public Sub ColumnsFor(ByVal n As Long)
    Dim k As Long, j As Long, a As Long, b As Long, c As Long, first As Long, fin As Long, taken As Boolean
    SegN = 0
    ReDim Seg(1 To 20)
    For k = 1 To OcN
        If Not Oc(k).bar And Not Oc(k).todo And Oc(k).s <= n And Oc(k).e >= n Then
            a = 0
            b = 1440
            If Oc(k).s = n Then a = Oc(k).sm
            If Oc(k).e = n Then b = Oc(k).em
            SegN = SegN + 1
            If SegN > UBound(Seg) Then
                ReDim Preserve Seg(1 To SegN * 2)
            End If
            j = SegN
            Do While j > 1
                If Seg(j - 1).a < a Or (Seg(j - 1).a = a And Seg(j - 1).b >= b) Then Exit Do
                Seg(j).o = Seg(j - 1).o
                Seg(j).a = Seg(j - 1).a
                Seg(j).b = Seg(j - 1).b
                j = j - 1
            Loop
            Seg(j).o = k
            Seg(j).a = a
            Seg(j).b = b
        End If
    Next k
    first = 1
    fin = -1
    For k = 1 To SegN
        If k > first And Seg(k).a >= fin Then
            CloseGroup first, k - 1
            first = k
            fin = -1
        End If
        c = 0
        Do
            taken = False
            For j = first To k - 1
                If Seg(j).col = c And LowEnd(j) > Seg(k).a Then taken = True
            Next j
            If Not taken Then Exit Do
            c = c + 1
        Loop
        Seg(k).col = c
        fin = MaxL(fin, LowEnd(k))
    Next k
    CloseGroup first, SegN
End Sub

' A very short item still needs room for its text
Private Function LowEnd(ByVal k As Long) As Long
    LowEnd = MaxL(Seg(k).b, Seg(k).a + 24)
End Function

Private Sub CloseGroup(ByVal first As Long, ByVal last As Long)
    Dim k As Long, j As Long, c As Long, cols As Long, taken As Boolean
    For k = first To last
        cols = MaxL(cols, Seg(k).col + 1)
    Next k
    For k = first To last
        Seg(k).cols = cols
        Seg(k).wide = 1
        For c = Seg(k).col + 1 To cols - 1
            taken = False
            For j = first To last
                If Seg(j).col = c And Seg(j).a < LowEnd(k) And LowEnd(j) > Seg(k).a Then taken = True
            Next j
            If taken Then Exit For
            Seg(k).wide = Seg(k).wide + 1
        Next c
    Next k
End Sub

' Minutes taken on a day; time shared by two items counts once
Public Function Booked(ByVal n As Long) As Long
    Dim k As Long, fin As Long
    ColumnsFor n
    For k = 1 To SegN
        If Seg(k).b > fin Then
            Booked = Booked + Seg(k).b - MaxL(Seg(k).a, fin)
            fin = Seg(k).b
        End If
    Next k
End Function

' ---- changes ---- scope of a repeat: 0 only this one, 1 this and all after it, 2 all of them
' Puts what is in slot dr in place of item i (0: a new item), which was opened on day onDay. -> its slot
Public Function SaveItem(ByVal i As Long, ByVal onDay As Long, ByVal dr As Long, ByVal scope As Long) As Long
    Dim k As Long, shift As Long, span As Long, was As Boolean, d As String
    It(dr).stamp = AppNow()
    If i = 0 Then
        k = NewSlot()
        Fill dr, k
        It(k).skip = ""
        It(k).done = ""
        Normalize k
        StoreNew k
        SaveItem = k
        Exit Function
    End If
    If scope = 1 And onDay = It(i).d1 Then scope = 2
    was = IsDone(i, onDay)
    shift = It(dr).d1 - onDay
    If It(i).rep = 0 Or scope = 2 Then
        StoreKeep i
        d = It(i).done
        If It(i).rep > 0 Then
            If It(dr).rep > 0 Then       ' everything moves by as much as this one did
                span = It(dr).d2 - It(dr).d1
                It(dr).d1 = It(i).d1 + shift
                It(dr).d2 = It(dr).d1 + span
                It(dr).skip = PartOf(It(i).skip, 0, 999999, shift)
                d = PartOf(It(i).done, 0, 999999, shift)
            Else
                d = ""
                If was Then d = CStr(It(dr).d1)
            End If
        End If
        Fill dr, i
        It(i).done = d
        Normalize i
        StoreItem i
        SaveItem = i
        Exit Function
    End If
    StoreKeep i
    k = NewSlot()
    Fill dr, k
    If scope = 0 Then
        It(k).rep = 0
        It(k).done = ""
        If was Then It(k).done = CStr(It(dr).d1)
        It(i).skip = It(i).skip & " " & CStr(onDay)
        It(i).done = Replace(It(i).done, " " & CStr(onDay) & " ", " ")
    Else
        It(k).skip = PartOf(It(i).skip, onDay, 999999, shift)
        It(k).done = PartOf(It(i).done, onDay, 999999, shift)
        It(i).skip = PartOf(It(i).skip, 0, onDay - 1, 0)
        It(i).done = PartOf(It(i).done, 0, onDay - 1, 0)
        It(i).till = onDay - 1
    End If
    It(i).stamp = It(dr).stamp
    Normalize i
    Normalize k
    StoreItem i
    StoreNew k
    SaveItem = k
End Function

Public Sub RemoveItem(ByVal i As Long, ByVal onDay As Long, ByVal scope As Long)
    StoreKeep i
    If It(i).rep > 0 And scope < 2 And Not (scope = 1 And onDay = It(i).d1) Then
        If scope = 1 Then It(i).till = onDay - 1 Else It(i).skip = It(i).skip & " " & CStr(onDay)
        It(i).stamp = AppNow()
        Normalize i
        Starts i, It(i).d1, It(i).d1 + 4000
        If NxN > 0 Then                  ' when no day is left, the whole item goes
            StoreItem i
            Exit Sub
        End If
    End If
    StoreDrop i
End Sub

Public Sub ToggleDone(ByVal i As Long, ByVal onDay As Long)
    StoreKeep i
    If It(i).rep = 0 Then
        If It(i).done = "" Then It(i).done = CStr(onDay) Else It(i).done = ""
    ElseIf HasDay(It(i).done, onDay) Then
        It(i).done = Replace(It(i).done, " " & CStr(onDay) & " ", " ")
    Else
        It(i).done = It(i).done & " " & CStr(onDay)
    End If
    It(i).stamp = AppNow()
    Normalize i
    StoreItem i
End Sub

' ---- putting off ---- n = 1: a day, to the next working day (Friday -> Monday); 2: a week, the same weekday.
' What is over or due today goes on from today, everything else from its own day
Public Function LaterDay(ByVal d As Long, ByVal n As Long) As Long
    If n = 1 Then
        LaterDay = Workday(MaxL(d, TodayNo()) + 1, 0)
    ElseIf d >= TodayNo() Then
        LaterDay = d + 7
    Else
        LaterDay = WeekStart(TodayNo(), 1) + 7 + (DowOf(d) + 6) Mod 7
    End If
End Function

Public Function LaterText(ByVal d As Long, ByVal n As Long) As String
    Dim x As Long
    x = LaterDay(d, n)
    If n = 2 Then
        LaterText = Piece("later", IIf(WeekStart(x, 1) = WeekStart(TodayNo(), 1) + 7, 2, 3))
    ElseIf x = TodayNo() + 1 Then
        LaterText = Piece("later", 0)
    ElseIf x = MaxL(d, TodayNo()) + 1 Then
        LaterText = Piece("later", 1)
    Else
        LaterText = Msg("u.todow", DowText(DowOf(x)))
    End If
End Function

' ---- words ----
Public Function RepeatText(ByVal i As Long) As String
    Dim s As Long
    s = It(i).d1
    Select Case It(i).rep
    Case 1: RepeatText = Msg("rep.day")
    Case 2: RepeatText = Msg("rep.weekday")
    Case 3, 4
        If It(i).rep = 3 Then RepeatText = Msg("rep.week") Else RepeatText = Msg("rep.week2")
        RepeatText = RepeatText & " " & DaysText(It(i).days)
    Case 5
        If Day(s) = 31 Then RepeatText = Msg("rep.monthend") Else RepeatText = Msg("rep.month", CStr(Day(s)))
    Case 6: RepeatText = Msg("rep.nth", Piece("nth", (Day(s) + 6) \ 7 - 1), DowText(DowOf(s)))
    Case 7: RepeatText = Msg("rep.year", MdText(s))
    End Select
End Function

' One weekday with its full name, several as initials with a dot between
Public Function DaysText(ByVal days As Long) As String
    Dim w As Long, d As Long, n As Long
    For w = 1 To 7
        d = w Mod 7
        If HasBit(days, d) Then
            If n > 0 Then DaysText = DaysText & Msg("dot")
            DaysText = DaysText & DowText(d)
            n = n + 1
        End If
    Next w
    If n = 1 Then DaysText = Msg("u.dow", DaysText)
End Function

Public Function CatNo(ByVal id As String) As Long
    Dim c As Long
    For c = 1 To CatN
        If CatId(c) = id Then
            CatNo = c
            Exit Function
        End If
    Next c
    CatNo = CatN                         ' a category that is gone: the last one
End Function

Public Function CatByName(ByVal s As String) As Long
    Dim c As Long
    For c = 1 To CatN
        If CatName(c) = s Then
            CatByName = c
            Exit Function
        End If
    Next c
End Function
