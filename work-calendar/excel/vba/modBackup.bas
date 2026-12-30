Option Explicit
' Once a day, before anything is changed, a copy of this workbook goes into a folder beside it.
' So a broken file, or something deleted by mistake, costs the work of one day at most.

Private Const KEEP As Long = 10

Private mDay As Long                     ' the day that has been seen to
Private mFolder As String                ' the folder with the copies, with a separator at its end
Private mName As String                  ' the file name without its ending, and the ending
Private mEnding As String
Private mDays() As Long                  ' the copies that are there, the newest first
Private mCount As Long
Private mNew As Boolean                  ' the folder has just been made

' Where the copy of today goes, "" = none is needed. unsaved: something was changed and not stored yet
Public Function CopyDue(ByVal unsaved As Boolean) As String
    Dim home As String
    If mDay = vToday Then Exit Function
    If gSample Or ItN = 0 Then Exit Function                      ' (nothing to keep yet: this is asked again at the next click)
    If CellText(SheetAt(SH_SET).Range("C12").Value2) = Msg("off") Then Exit Function
    mDay = vToday
    If CannotSave() Then Exit Function
    home = BookFolder()
    If InStr(home, "://") > 0 Then       ' (OneDrive and SharePoint keep older versions themselves)
        Tell Msg("copy.cloud")
        Exit Function
    End If
    If CopyDay() > 0 Then
        Tell Msg("copy.itself")
        Exit Function
    End If
    mFolder = home & Msg("copy.folder", mName) & Right$(home, 1)
    FindCopies
    If mCount > 0 Then
        Tell Msg("copy.last", MdwText(mDays(1)), CStr(mCount))
        If Not unsaved And Not IsNewer(home & mName & mEnding, PathOf(mDays(1))) Then Exit Function
    End If
    If Dir$(PathOf(vToday)) = "" Then CopyDue = PathOf(vToday)
End Function

' Makes it, and takes the oldest ones away. The answer is what should be said about it: only when it did not work, and the first time
Public Function StoreCopy(ByVal path As String) As String
    Dim k As Long
    mNew = False
    If Not MakeCopy(path) Then
        Tell Msg("copy.failed", MdwText(vToday))
        StoreCopy = Msg("ui.notcopied")
        Exit Function
    End If
    If mNew Then StoreCopy = Msg("ui.firstcopy", Msg("copy.folder", mName))
    For k = KEEP To mCount
        Drop PathOf(mDays(k))
    Next k
    Tell Msg("copy.last", MdwText(vToday), CStr(MinL(mCount + 1, KEEP)))
End Function

Private Function MakeCopy(ByVal path As String) As Boolean
    Dim folder As String
    On Error GoTo bad
    Application.DisplayAlerts = False
    folder = Left$(mFolder, Len(mFolder) - 1)
    If Dir$(folder, 16) = "" Then        ' (16: folders too)
        MkDir folder
        mNew = True
    End If
    CopyBook path
    MakeCopy = (Dir$(path) <> "")
bad:
    Application.DisplayAlerts = True
End Function

Private Sub Drop(ByVal path As String)
    On Error Resume Next
    Kill path
End Sub

' This workbook is such a copy itself: of which day, 0 = it is none
Public Function CopyDay() As Long
    Dim s As String, f As String, i As Long
    SplitName
    s = Right$(mName, 11)
    If Not (s Like " ####-##-##") Then Exit Function
    f = BookFolder()
    f = Left$(f, MaxL(Len(f) - 1, 0))
    For i = Len(f) To 1 Step -1
        If InStr("/\", Mid$(f, i, 1)) > 0 Then Exit For
    Next i
    If Mid$(f, i + 1) = Msg("copy.folder", Left$(mName, Len(mName) - 11)) Then CopyDay = IsoNo(s)
End Function

Private Sub SplitName()
    Dim s As String, p As Long
    s = BookFile()
    p = InStrRev(s, ".")
    If p = 0 Then p = Len(s) + 1
    mName = Left$(s, p - 1)
    mEnding = Mid$(s, p)
End Sub

Private Function PathOf(ByVal d As Long) As String
    PathOf = mFolder & mName & " " & Iso(d) & mEnding
End Function

' All copies of this file. One that was changed on a later day is not among them: somebody went on working with it
Private Sub FindCopies()
    Dim f As String, s As String, d As Long, n As Long, k As Long, i As Long, found() As Long
    ReDim found(1 To 1)
    f = Dir$(mFolder & mName & " *" & mEnding)
    Do While f <> ""
        d = 0
        s = Mid$(f, Len(mName) + 1)
        If Left$(f, Len(mName)) = mName And Mid$(s, 12) = mEnding And Left$(s, 11) Like " ####-##-##" Then d = IsoNo(Left$(s, 11))
        If d > 0 And d <= vToday Then
            n = n + 1
            ReDim Preserve found(1 To n)
            found(n) = d
        End If
        f = Dir$()
    Loop
    mCount = 0
    ReDim mDays(1 To MaxL(n, 1))
    For k = 1 To n
        If Int(TimeOf(PathOf(found(k)))) = found(k) Then
            mCount = mCount + 1
            i = mCount
            Do While i > 1
                If mDays(i - 1) > found(k) Then Exit Do
                mDays(i) = mDays(i - 1)
                i = i - 1
            Loop
            mDays(i) = found(k)
        End If
    Next k
End Sub

' When a file was written, 0 = that cannot be told
Private Function TimeOf(ByVal path As String) As Double
    On Error Resume Next
    TimeOf = FileTime(path)
End Function

' Was the first one written after the second one? (Files know their time to the second or two: the same time counts as later)
Private Function IsNewer(ByVal a As String, ByVal b As String) As Boolean
    IsNewer = True
    If TimeOf(a) > 0 And TimeOf(b) > 0 Then IsNewer = (TimeOf(a) >= TimeOf(b))
End Function

' The line below the choice on the settings sheet
Private Sub Tell(ByVal s As String)
    On Error Resume Next
    SheetAt(SH_SET).Range("B13").Value = s
End Sub
