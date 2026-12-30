Option Explicit
' LibreOffice's way of doing what vba/modDraw.bas does in Excel (used by the tests only)

Public gFiles As String                  ' the answer of the file dialogs
Public gSaves As Long                    ' how often the file would have been saved
Public gSavedAt As Double                ' ... and when it was the last time
Public gLocked As Boolean                ' opened for reading only
Public gFolder As String                 ' where the file is, and its name ("" = as it really is)
Public gBook As String
Public gNoCopy As Boolean                ' copies cannot be made
Public gRoom As String                   ' how wide the calendar may be ("" = as designed)

Public gUndo As String                   ' what Ctrl+Z would do
Public gClip As String                   ' what was copied somewhere else, and the cell of the calendar that is selected
Public gCursor As String

Public gMark(1 To 4000) As Long          ' what was changed of each shape, see TestMarks

Private mUno As Collection               ' the shapes as LibreOffice itself knows them, by name

Private Function UnoOf(ByVal o As Object) As Object
    Dim i As Long, n As Long, page As Object, u As Object
    If mUno Is Nothing Then
        Set mUno = New Collection
        For n = 0 To 3
            Set page = ThisComponent.Sheets.getByIndex(n).DrawPage
            For i = 0 To page.Count - 1
                Set u = page.getByIndex(i)
                mUno.Add u, u.Name
            Next i
        Next n
    End If
    Set UnoOf = mUno.Item(o.Name)
End Function

Public Function UnoText(ByVal o As Object) As String
    Dim u As Object
    Set u = UnoOf(o)
    UnoText = u.String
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

Public Sub OfferUndo(ByVal label As String, ByVal macro As String)
    gUndo = macro
End Sub

' On the calendar one line goes into the selected cell and several are refused; on the other sheet they go below the last line
Public Function PasteHere() As Boolean
    Dim r As Object, v As Variant, k As Long
    If ActiveSheet.Name = SheetAt(1).Name Then
        If gCursor = "" Or gClip = "" Or InStr(gClip, vbLf) > 0 Then Exit Function
        Set r = Cel(gCursor)
        r.Cells(1, 1).Value = gClip
        Typed r
    Else
        k = 5
        Do While CellText(ActiveSheet.Cells(k, 1).Value2) <> ""
            k = k + 1
        Loop
        PutLines k, 1, gClip, False
    End If
    PasteHere = True
End Function

Public Function HasText() As Boolean
    HasText = (gClip <> "")
End Function

Public Function CursorIn(ByVal r As Object) As Boolean
    If gCursor <> "" Then CursorIn = (r.Address = Cel(gCursor).Address)
End Function

Public Function IsWrong(ByVal r As Object, ByVal v As Variant) As Boolean
    IsWrong = (ThisComponent.Sheets.getByIndex(3).getCellByPosition(r.Column - 1, r.Row - 1).getError() <> 0)
End Function

Public Sub CleanArea(ByVal r As Object)
    r.UnMerge
    r.Validation.Delete
End Sub

Public Sub DropPictures(ByVal ws As Object, ByVal row1 As Long)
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
    gSavedAt = AppNow()
End Sub

Public Function BookFolder() As String
    BookFolder = gFolder
    If gFolder = "" Then BookFolder = ThisWorkbook.Path & "/"
End Function

Public Function BookFile() As String
    BookFile = gBook
    If gBook = "" Then BookFile = "test.xlsm"
End Function

' In place of a copy: when it was made (in minutes), and what somebody would find in it
Public Sub CopyBook(ByVal path As String)
    Dim s As String, r As Long, ws As Object
    If gNoCopy Then Err.Raise 1004, , "there is no room"
    Set ws = SheetAt(SH_DATA)
    For r = 5 To 40
        If CellText(ws.Cells(r, 2).Value2) <> "" Then s = s & ", " & CellText(ws.Cells(r, 2).Value2)
    Next r
    WriteFile path, CLng(AppNow() * 1440) & " " & IIf(IsShown(Ix("v0")), "covered", "OPEN") & ": " & Mid$(s, 3)
End Sub

Public Function FileTime(ByVal path As String) As Double
    FileTime = gSavedAt
    If path <> BookFolder() & BookFile() Then FileTime = Val(ReadFile(path)) / 1440#
End Function
