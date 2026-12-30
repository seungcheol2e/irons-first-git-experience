Option Explicit
' Excel tells what happens; modApp does the work.

Private Sub Workbook_Open()
    OpenApp
End Sub

Private Sub Workbook_Activate()
    If gReady Then SheetShown
End Sub

Private Sub Workbook_Deactivate()
    NoCut
    Keys 0
End Sub

Private Sub Workbook_SheetActivate(ByVal Sh As Object)
    If gReady Then SheetShown
End Sub

Private Sub Workbook_SheetDeactivate(ByVal Sh As Object)
    If Sh.Name = SheetAt(SH_CAL).Name Then NoCut
End Sub

Private Sub Workbook_SheetSelectionChange(ByVal Sh As Object, ByVal Target As Range)
    If Sh.Name = SheetAt(SH_CAL).Name Then NoCut
End Sub

Private Sub Workbook_SheetChange(ByVal Sh As Object, ByVal Target As Range)
    Select Case Sh.Name
    Case SheetAt(SH_CAL).Name
        Typed Target
    Case SheetAt(SH_DATA).Name, SheetAt(SH_SET).Name
        OtherSheetTyped
    Case SheetAt(SH_MANY).Name
        ManyChanged Target
    End Select
End Sub

Private Sub Workbook_WindowResize(ByVal Wn As Window)
    If gReady Then FitAgain
End Sub

Private Sub Workbook_BeforeSave(ByVal SaveAsUI As Boolean, Cancel As Boolean)
    BeforeSaving
End Sub

Private Sub Workbook_AfterSave(ByVal Success As Boolean)
    AfterSaving Success
End Sub
