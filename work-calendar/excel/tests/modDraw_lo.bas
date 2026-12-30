Option Explicit
' LibreOffice's way of doing what vba/modDraw.bas does in Excel (used by the tests only)

Public gFiles As String                  ' the answer of the file dialogs
Public gSaves As Long                    ' how often the file would have been saved
Public gLocked As Boolean                ' opened for reading only
Public gRoom As String                   ' how wide the calendar may be ("" = as designed)

Public gMark(1 To 4000) As Long          ' what was changed of each shape, see TestMarks

Private mUno As Collection               ' the shapes as LibreOffice itself knows them, by name

Private Function UnoOf(ByVal o As Object) As Object
    Dim i As Long, page As Object, u As Object
    If mUno Is Nothing Then
        Set mUno = New Collection
        Set page = ThisComponent.Sheets.getByIndex(0).DrawPage
        For i = 0 To page.Count - 1
            Set u = page.getByIndex(i)
            mUno.Add u, u.Name
        Next i
    End If
    Set UnoOf = mUno.Item(o.Name)
End Function

Public Function DrawnNow(ByVal o As Object) As Boolean
    Dim u As Object
    Set u = UnoOf(o)
    DrawnNow = u.Visible
End Function

Public Sub DrawShown(ByVal o As Object, ByVal isOn As Boolean)
    Dim u As Object
    Set u = UnoOf(o)
    u.Visible = isOn
End Sub

Public Sub DrawText(ByVal o As Object, ByVal s As String)
    Dim u As Object
    Set u = UnoOf(o)
    u.String = Replace(s, vbCr, vbLf)
End Sub

Private Function AllOf(ByVal u As Object) As Object
    Dim c As Object
    Set c = u.createTextCursor()
    c.gotoStart False
    c.gotoEnd True
    Set AllOf = c
End Function

Public Sub DrawInk(ByVal o As Object, ByVal c As Long)
    Dim u As Object
    Set u = AllOf(UnoOf(o))
    u.CharColor = (c Mod 256) * 65536 + ((c \ 256) Mod 256) * 256 + (c \ 65536) Mod 256
End Sub

Public Sub DrawBold(ByVal o As Object, ByVal isOn As Boolean)
    Dim u As Object
    Set u = AllOf(UnoOf(o))
    u.CharWeight = IIf(isOn, 150, 100)
    u.CharWeightAsian = IIf(isOn, 150, 100)
End Sub

Public Sub DrawStrike(ByVal o As Object, ByVal isOn As Boolean)
    Dim u As Object
    Set u = AllOf(UnoOf(o))
    u.CharStrikeout = IIf(isOn, 1, 0)
End Sub

Public Sub DrawTop(ByVal o As Object, ByVal points As Double)
    Dim u As Object
    Set u = UnoOf(o)
    u.TextUpperDistance = CLng(points * 35.2778)
End Sub

Public Sub DrawCorner(ByVal o As Object, ByVal part As Double)
    Dim u As Object, g As Variant, a As Variant, i As Long
    Set u = UnoOf(o)
    g = u.CustomShapeGeometry
    For i = 0 To UBound(g)
        If g(i).Name = "AdjustmentValues" Then
            a = g(i).Value
            a(0).Value = part * 100000
            g(i).Value = a
        End If
    Next i
    u.CustomShapeGeometry = g
End Sub

Public Function RoomNow() As String
    RoomNow = gRoom
End Function

Public Function RoomFor(ByVal ws As Worksheet, ByVal deep As Long) As Double
    RoomFor = 1000
    If gRoom <> "" Then RoomFor = CDbl(Val(gRoom))
End Function

Public Sub LockScreen(ByVal ws As Worksheet, ByVal area As String)
End Sub

Public Sub SetKey(ByVal key As String, ByVal macro As String)
End Sub

Public Sub OfferUndo(ByVal label As String)
End Sub

Public Function AskOpen(ByVal title As String, ByVal kinds As String) As String
    AskOpen = gFiles
End Function

Public Function AskSave(ByVal title As String, ByVal kinds As String, ByVal name As String) As String
    AskSave = gFiles
End Function

Public Function CannotSave() As Boolean
    CannotSave = gLocked
End Function

Public Sub SaveFile()
    gSaves = gSaves + 1
End Sub
