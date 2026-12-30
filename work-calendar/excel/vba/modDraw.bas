Option Explicit
' The few things for which every spreadsheet program has its own way.
' (The tests run in LibreOffice, with tests/modDraw_lo.bas in place of this file.)

Public Function DrawnNow(ByVal o As Shape) As Boolean
    DrawnNow = (o.Visible <> 0)
End Function

Public Sub DrawShown(ByVal o As Shape, ByVal isOn As Boolean)
    If isOn Then
        o.Visible = -1
    Else
        o.Visible = 0
    End If
End Sub

Public Sub DrawText(ByVal o As Shape, ByVal s As String)
    o.TextFrame2.TextRange.Text = s
End Sub

Public Sub DrawInk(ByVal o As Shape, ByVal c As Long)
    o.TextFrame2.TextRange.Font.Fill.ForeColor.RGB = c
End Sub

Public Sub DrawBold(ByVal o As Shape, ByVal isOn As Boolean)
    If isOn Then
        o.TextFrame2.TextRange.Font.Bold = -1
    Else
        o.TextFrame2.TextRange.Font.Bold = 0
    End If
End Sub

Public Sub DrawStrike(ByVal o As Shape, ByVal isOn As Boolean)
    If isOn Then
        o.TextFrame2.TextRange.Font.StrikeThrough = -1
    Else
        o.TextFrame2.TextRange.Font.StrikeThrough = 0
    End If
End Sub

Public Sub DrawTop(ByVal o As Shape, ByVal points As Double)
    o.TextFrame2.MarginTop = points
End Sub

Public Sub DrawCorner(ByVal o As Shape, ByVal part As Double)
    o.Adjustments.Item(1) = part
End Sub

' Another text when the window, the ribbon or the formula bar leaves another room for the sheet
Public Function RoomNow() As String
    On Error Resume Next
    RoomNow = CStr(CLng(ActiveWindow.UsableWidth)) & " " & CStr(CLng(ActiveWindow.UsableHeight))
End Function

' Finds the zoom at which the whole height can be seen, and how wide the calendar may be then.
' Both are measured by letting Excel zoom to a selection, so ribbon, scroll bars and screen scaling are all counted.
Public Function RoomFor(ByVal ws As Worksheet, ByVal deep As Long) As Double
    Dim w As Window, high As Double, wide As Double, z As Double, total As Double, was As Range
    RoomFor = gW
    Set w = ActiveWindow
    If w Is Nothing Then Exit Function
    If w.WindowState = xlMinimized Then Exit Function
    Set was = ActiveCell
    w.ScrollRow = 1
    w.ScrollColumn = 1
    total = ws.Range("A1:K1").Width / PT
    ws.Range("A1:A" & deep).Select
    w.Zoom = True
    high = w.Zoom
    ws.Range("A1:K1").Select
    w.Zoom = True
    wide = w.Zoom * total / 100          ' pixels of the design that fit side by side at 100 %
    z = high
    If wide * 100 / z < 1240 Then z = wide * 100 / 1240
    If z < 45 Then z = 45
    If z > 160 Then z = 160
    z = Int(z)
    w.Zoom = z
    If Not was Is Nothing Then was.Select
    w.ScrollRow = 1
    w.ScrollColumn = 1
    RoomFor = Int(wide * 100 / z) - 440
    If RoomFor < 800 Then RoomFor = 800
    If RoomFor > 1500 Then RoomFor = 1500
End Function

' Only these cells can be reached, and the sheet does not scroll away
Public Sub LockScreen(ByVal ws As Worksheet, ByVal area As String)
    ws.ScrollArea = area
    ws.EnableSelection = xlUnlockedCells
End Sub

Public Sub SetKey(ByVal key As String, ByVal macro As String)
    If macro = "" Then
        Application.OnKey key
    Else
        Application.OnKey key, "'" & Replace(ThisWorkbook.Name, "'", "''") & "'!" & macro
    End If
End Sub

Public Sub OfferUndo(ByVal label As String, ByVal macro As String)
    Application.OnUndo label, "'" & Replace(ThisWorkbook.Name, "'", "''") & "'!" & macro
End Sub

' ---- pasting ---- False: Excel refused it
Public Function PasteHere() As Boolean
    On Error GoTo no
    ActiveSheet.Paste
    PasteHere = True
    Exit Function
no:
End Function

Public Function HasText() As Boolean
    Dim v As Variant
    For Each v In Application.ClipboardFormats
        If v = xlClipboardFormatText Then HasText = True
    Next v
End Function

Public Function CursorIn(ByVal r As Range) As Boolean
    If ActiveCell Is Nothing Then Exit Function
    If ActiveCell.Worksheet.Name = r.Worksheet.Name Then CursorIn = Not (Application.Intersect(ActiveCell, r) Is Nothing)
End Function

' A formula that cannot be worked out. v is its value
Public Function IsWrong(ByVal r As Range, ByVal v As Variant) As Boolean
    IsWrong = IsError(v)
End Function

' What cells from a mail, a web page or another workbook bring along: tables, merged cells, links, lists, rules and notes
Public Sub CleanArea(ByVal r As Range)
    Dim n As Long
    On Error Resume Next
    For n = r.Worksheet.ListObjects.Count To 1 Step -1
        r.Worksheet.ListObjects.Item(n).Unlist
    Next n
    r.UnMerge
    r.Hyperlinks.Delete
    r.Validation.Delete
    r.FormatConditions.Delete
    r.ClearComments
End Sub

' ... and pictures: all that stand in this row or below it
Public Sub DropPictures(ByVal ws As Worksheet, ByVal row1 As Long)
    Dim n As Long
    On Error Resume Next
    For n = ws.Shapes.Count To 1 Step -1
        If ws.Shapes.Item(n).Type <> 8 Then              ' (8: the arrow of a list)
            If ws.Shapes.Item(n).TopLeftCell.Row >= row1 Then ws.Shapes.Item(n).Delete
        End If
    Next n
End Sub

' Opened for reading only, or not stored yet
Public Function CannotSave() As Boolean
    CannotSave = (ThisWorkbook.ReadOnly Or ThisWorkbook.Path = "")
End Function

Public Sub SaveFile()
    ThisWorkbook.Save
End Sub

' Where this file is, with a separator at the end, and its name
Public Function BookFolder() As String
    Dim s As String
    s = ThisWorkbook.Path
    If Right$(s, 1) <> Application.PathSeparator Then s = s & Application.PathSeparator
    BookFolder = s
End Function

Public Function BookFile() As String
    BookFile = ThisWorkbook.Name
End Function

Public Sub CopyBook(ByVal path As String)
    ThisWorkbook.SaveCopyAs path
End Sub

' When a file was written last
Public Function FileTime(ByVal path As String) As Double
    FileTime = CDbl(FileDateTime(path))
End Function

' A file name the user chooses, "" = none
Public Function AskOpen(ByVal title As String, ByVal kinds As String) As String
    Dim v As Variant
    v = Application.GetOpenFilename(kinds, 1, title)
    If VarType(v) = vbString Then AskOpen = v
End Function

Public Function AskSave(ByVal title As String, ByVal kinds As String, ByVal name As String) As String
    Dim v As Variant
    v = Application.GetSaveAsFilename(name, kinds, 1, title)
    If VarType(v) = vbString Then AskSave = v
End Function
