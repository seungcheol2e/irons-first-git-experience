Option Explicit
' The shapes on the calendar sheet. make/design.py draws them and the sheet _APP lists them;
' the macros only move them, write in them, colour them and hide them.
' Positions are pixels of the design. A property is written only when it really changes, which keeps the screen quick.

Public Const PT As Double = 0.75         ' points in a pixel

Public ShN As Long
Public ShName() As String
Public ShGroup() As String
Public ShPin() As String                 ' what it follows when the window is wider, see Refit
Public ShRole() As String                ' what the accent colour does to it
Public ShX() As Double                   ' its place in the design
Public ShY() As Double
Public ShW() As Double
Public ShH() As Double
Public HitI() As Long                    ' what a click on it means: an item,
Public HitD() As Long                    ' a day,
Public HitM() As Long                    ' a time or another number
Public gW As Double                      ' width of the calendar now
Public gD As Double                      ' ... and how much wider that is than the design

Private mObj() As Shape
Private mNo As Collection                ' name -> number
Private mX() As Double                   ' what was written last
Private mY() As Double
Private mW() As Double
Private mH() As Double
Private mOn() As Long
Private mText() As String
Private mInk() As Long
Private mFill() As Long
Private mClear() As Double
Private mLine() As Long
Private mNone() As Double
Private mBold() As Long
Private mStrike() As Long
Private mTop() As Double
Private mCorner() As Double

Public Sub ShapesLoad()
    Dim v As Variant, k As Long, s As Shape, ws As Worksheet
    Set ws = ThisWorkbook.Worksheets("_APP")
    v = ws.Range("A1:H" & ws.UsedRange.Rows.Count).Value2
    ShN = UBound(v, 1)
    ReDim ShName(1 To ShN)
    ReDim ShGroup(1 To ShN)
    ReDim ShPin(1 To ShN)
    ReDim ShRole(1 To ShN)
    ReDim ShX(1 To ShN)
    ReDim ShY(1 To ShN)
    ReDim ShW(1 To ShN)
    ReDim ShH(1 To ShN)
    ReDim HitI(1 To ShN)
    ReDim HitD(1 To ShN)
    ReDim HitM(1 To ShN)
    ReDim mObj(1 To ShN)
    ReDim mX(1 To ShN)
    ReDim mY(1 To ShN)
    ReDim mW(1 To ShN)
    ReDim mH(1 To ShN)
    ReDim mOn(1 To ShN)
    ReDim mText(1 To ShN)
    ReDim mInk(1 To ShN)
    ReDim mFill(1 To ShN)
    ReDim mClear(1 To ShN)
    ReDim mLine(1 To ShN)
    ReDim mNone(1 To ShN)
    ReDim mBold(1 To ShN)
    ReDim mStrike(1 To ShN)
    ReDim mTop(1 To ShN)
    ReDim mCorner(1 To ShN)
    Set mNo = New Collection
    For k = 1 To ShN
        ShName(k) = CStr(v(k, 1))
        mNo.Add CLng(k), ShName(k)
        ShGroup(k) = CellText(v(k, 2))
        ShPin(k) = CellText(v(k, 3))
        ShX(k) = CDbl(v(k, 4))
        ShY(k) = CDbl(v(k, 5))
        ShW(k) = CDbl(v(k, 6))
        ShH(k) = CDbl(v(k, 7))
        ShRole(k) = CellText(v(k, 8))
        mX(k) = -9999
        mY(k) = -9999
        mW(k) = -9999
        mH(k) = -9999
        mInk(k) = -1
        mFill(k) = -1
        mClear(k) = -1
        mLine(k) = -1
        mNone(k) = -1
        mBold(k) = -1
        mStrike(k) = -1
        mTop(k) = -1
        mCorner(k) = -1
    Next k
    For Each s In ThisWorkbook.Worksheets(SH_CAL).Shapes
        k = NumberOf(s.Name)
        If k > 0 Then
            Set mObj(k) = s
            If DrawnNow(s) Then mOn(k) = 1
        End If
    Next s
    If gW = 0 Then gW = 1000
End Sub

' The number of the shape with this name, 0 = there is none
Public Function NumberOf(ByVal name As String) As Long
    On Error Resume Next
    NumberOf = mNo.Item(name)
    On Error GoTo 0
End Function

Public Function Ix(ByVal name As String) As Long
    Ix = mNo.Item(name)
End Function

' "cb" and 7 -> "cb007"
Public Function I2(ByVal name As String, ByVal n As Long) As Long
    I2 = mNo.Item(name & Right$("0" & CStr(n), 2))
End Function

Public Function I3(ByVal name As String, ByVal n As Long) As Long
    I3 = mNo.Item(name & Right$("00" & CStr(n), 3))
End Function

' ---- where ----
Public Sub Move(ByVal k As Long, ByVal x As Double, ByVal y As Double, ByVal w As Double, ByVal h As Double)
    If Abs(mW(k) - w) > 0.02 Then
        mObj(k).Width = w * PT
        mW(k) = w
    End If
    If Abs(mH(k) - h) > 0.02 Then
        mObj(k).Height = h * PT
        mH(k) = h
    End If
    If Abs(mX(k) - x) > 0.02 Then
        mObj(k).Left = x * PT
        mX(k) = x
    End If
    If Abs(mY(k) - y) > 0.02 Then
        mObj(k).Top = y * PT
        mY(k) = y
    End If
End Sub

Public Sub Place(ByVal k As Long, ByVal x As Double, ByVal y As Double, ByVal w As Double, ByVal h As Double)
    Move k, x, y, w, h
    Show k
End Sub

' At its own place from left to right, but at the height y
Public Sub PlaceAt(ByVal k As Long, ByVal y As Double)
    Place k, PinX(k), y, PinW(k), ShH(k)
End Sub

' Where a shape of the design stands now that the calendar is gD wider:
' W grows with it, M and C keep to the middle, L stays, everything else moves along
Public Function PinX(ByVal k As Long) As Double
    PinX = ShX(k)
    Select Case ShPin(k)
    Case "L", "W", ""
    Case "M", "C": PinX = PinX + gD / 2
    Case Else: PinX = PinX + gD
    End Select
End Function

Public Function PinW(ByVal k As Long) As Double
    PinW = ShW(k)
    If ShPin(k) = "W" Then PinW = PinW + gD
End Function

' After the width has changed
Public Sub Refit(ByVal wide As Double)
    Dim k As Long
    gW = wide
    gD = wide - 1000
    For k = 1 To ShN
        If mY(k) < -9000 Then
            If mOn(k) <> 0 Or (ShPin(k) <> "L" And ShPin(k) <> "") Then Settle k
        ElseIf ShPin(k) <> "L" And ShPin(k) <> "" Then
            Move k, PinX(k), mY(k), PinW(k), mH(k)
        End If
    Next k
End Sub

' To its place in the design. A file keeps places as parts of cells, and these are not equally wide on every screen
Private Sub Settle(ByVal k As Long)
    Move k, PinX(k), ShY(k), PinW(k), ShH(k)
End Sub

' Round corners keep their size when the shape has another one (Excel keeps them as a part of the shorter side)
Public Sub Corner(ByVal k As Long, ByVal px As Double)
    Dim side As Double, part As Double
    side = mW(k)
    If mH(k) < side Then side = mH(k)
    If side < 1 Then Exit Sub
    part = px / side
    If part > 0.5 Then part = 0.5
    If Abs(mCorner(k) - part) > 0.002 Then
        DrawCorner mObj(k), part
        mCorner(k) = part
    End If
End Sub

' ---- seen or not ----
Public Sub Show(ByVal k As Long)
    If mOn(k) = 0 Then
        If mX(k) < -9000 Then Settle k
        DrawShown mObj(k), True
        mOn(k) = 1
    End If
End Sub

Public Sub Hide(ByVal k As Long)
    If mOn(k) <> 0 Then
        DrawShown mObj(k), False
        mOn(k) = 0
    End If
End Sub

Public Function IsShown(ByVal k As Long) As Boolean
    IsShown = (mOn(k) <> 0)
End Function

Public Sub HideGroup(ByVal group As String)
    Dim k As Long
    For k = 1 To ShN
        If mOn(k) <> 0 Then
            If ShGroup(k) = group Then Hide k
        End If
    Next k
End Sub

Public Sub ShowGroup(ByVal group As String)
    Dim k As Long
    For k = 1 To ShN
        If mOn(k) = 0 Then
            If ShGroup(k) = group Then Show k
        End If
    Next k
End Sub

' ---- text ---- an empty text hides the shape: emptied shapes forget their font
Public Sub Say(ByVal k As Long, ByVal s As String)
    If s = "" Then
        Hide k
    Else
        If mText(k) <> s Then
            DrawText mObj(k), s
            mText(k) = s
        End If
        Show k
    End If
End Sub

Public Function Said(ByVal k As Long) As String
    If mOn(k) <> 0 Then Said = mText(k)
End Function

Public Sub Ink(ByVal k As Long, ByVal c As Long)
    If mInk(k) <> c Then
        DrawInk mObj(k), c
        mInk(k) = c
    End If
End Sub

Public Sub Bold(ByVal k As Long, ByVal isOn As Boolean)
    Dim v As Long
    If isOn Then v = 1
    If mBold(k) <> v Then
        DrawBold mObj(k), isOn
        mBold(k) = v
    End If
End Sub

Public Sub Strike(ByVal k As Long, ByVal isOn As Boolean)
    Dim v As Long
    If isOn Then v = 1
    If mStrike(k) <> v Then
        DrawStrike mObj(k), isOn
        mStrike(k) = v
    End If
End Sub

' Room above the text
Public Sub TopGap(ByVal k As Long, ByVal px As Double)
    If px < 0 Then px = 0
    If Abs(mTop(k) - px) > 0.2 Then
        DrawTop mObj(k), px * PT
        mTop(k) = px
    End If
End Sub

' ---- colour ---- clear: 0 = solid, 1 = cannot be seen (but can still be clicked)
Public Sub Paint(ByVal k As Long, ByVal c As Long, ByVal clear As Double)
    If mFill(k) <> c Then
        mObj(k).Fill.ForeColor.RGB = c
        mFill(k) = c
        mClear(k) = -1
    End If
    If Abs(mClear(k) - clear) > 0.001 Then
        mObj(k).Fill.Transparency = clear
        mClear(k) = clear
    End If
End Sub

Public Sub Edge(ByVal k As Long, ByVal c As Long)
    If mLine(k) <> c Then
        mObj(k).Line.ForeColor.RGB = c
        mLine(k) = c
    End If
End Sub

' part of colour a in white: Mix(blue, 0.2) is a light blue
Public Function Mix(ByVal c As Long, ByVal part As Double) As Long
    Mix = RGB(Blend(c Mod 256, part), Blend((c \ 256) Mod 256, part), Blend((c \ 65536) Mod 256, part))
End Function

Private Function Blend(ByVal v As Long, ByVal part As Double) As Long
    Blend = CLng(255 - (255 - v) * part)
End Function

' ---- how wide is a text? ---- (Malgun Gothic, in pixels)
Public Function WidthOf(ByVal s As String, ByVal size As Double, ByVal isBold As Boolean) As Double
    Dim i As Long, c As Long, w As Double
    For i = 1 To Len(s)
        c = AscW(Mid$(s, i, 1))
        If c < 0 Or c > 4351 Then
            w = w + 0.93
        ElseIf c >= 48 And c <= 57 Then
            w = w + 0.56
        ElseIf c = 32 Then
            w = w + 0.35
        ElseIf c = 33 Or c = 39 Or c = 44 Or c = 46 Or c = 58 Or c = 59 Or c = 73 Or c = 105 Or c = 106 Or c = 108 Or c = 124 Or c = 183 Then
            w = w + 0.28
        ElseIf c = 40 Or c = 41 Or c = 45 Or c = 91 Or c = 93 Or c = 102 Or c = 114 Or c = 116 Then
            w = w + 0.39
        ElseIf c = 77 Or c = 87 Or c = 109 Or c = 119 Or c = 64 Or c = 37 Then
            w = w + 0.9
        ElseIf c >= 65 And c <= 90 Then
            w = w + 0.67
        Else
            w = w + 0.57
        End If
    Next i
    WidthOf = w * size / PT
    If isBold Then WidthOf = WidthOf * 1.03
End Function

' As much of the text as fits
Public Function Fit(ByVal s As String, ByVal most As Double, ByVal size As Double, ByVal isBold As Boolean) As String
    Dim n As Long
    Fit = s
    If WidthOf(s, size, isBold) <= most Then Exit Function
    n = Len(s)
    Do While n > 1
        n = n - 1
        Fit = RTrim$(Left$(s, n)) & ChrW(8230)
        If WidthOf(Fit, size, isBold) <= most Then Exit Function
    Loop
End Function

' The same in several lines
Public Function Folded(ByVal s As String, ByVal most As Double, ByVal size As Double, ByVal isBold As Boolean, ByVal lines As Long) As String
    Dim n As Long, p As Long, out As String
    Do While lines > 1 And WidthOf(s, size, isBold) > most
        n = Len(s)
        Do While n > 1 And WidthOf(Left$(s, n), size, isBold) > most
            n = n - 1
        Loop
        p = InStrRev(Left$(s, n + 1), " ")
        If p > 1 And p > n \ 3 Then n = p - 1
        out = out & RTrim$(Left$(s, n)) & vbCr
        s = LTrim$(Mid$(s, n + 1))
        lines = lines - 1
    Loop
    Folded = out & Fit(s, most, size, isBold)
End Function
