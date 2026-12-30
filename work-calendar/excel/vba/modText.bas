Option Explicit
' Everything the screen says is kept on the hidden sheet _MSG, so this source stays plain ASCII
' and never breaks on a PC with another code page.

Private mText As Collection

Public Function Msg(ByVal key As String, Optional ByVal a As Variant, Optional ByVal b As Variant, Optional ByVal c As Variant) As String
    Dim s As String
    If mText Is Nothing Then LoadText
    s = mText.Item(key)
    If Not IsMissing(c) Then s = Replace(s, "{2}", CStr(c))
    If Not IsMissing(b) Then s = Replace(s, "{1}", CStr(b))
    If Not IsMissing(a) Then s = Replace(s, "{0}", CStr(a))
    Msg = s
End Function

' A regular expression from _MSG, as it is
Public Function RawText(ByVal key As String) As String
    If mText Is Nothing Then LoadText
    RawText = mText.Item(key)
End Function

' The n-th piece (from 0) of a text like "a|b|c"
Public Function Piece(ByVal key As String, ByVal n As Long) As String
    Dim v As Variant
    v = Split(RawText(key), "|")
    If n >= 0 And n <= UBound(v) Then Piece = v(n)
End Function

' Where a text stands in "a|b|c": 0, 1, 2 ... or -1
Public Function PieceNo(ByVal key As String, ByVal s As String) As Long
    Dim v As Variant, i As Long
    PieceNo = -1
    v = Split(RawText(key), "|")
    For i = 0 To UBound(v)
        If v(i) = s Then
            PieceNo = i
            Exit Function
        End If
    Next i
End Function

Private Sub LoadText()
    Dim v As Variant, r As Long, ws As Worksheet
    Set ws = ThisWorkbook.Worksheets("_MSG")
    Set mText = New Collection
    v = ws.Range("A1:B" & (ws.UsedRange.Rows.Count + 1)).Value
    For r = 1 To UBound(v, 1)
        If Len(v(r, 1)) > 0 Then mText.Add CStr(v(r, 2)), CStr(v(r, 1))
    Next r
End Sub

Public Function MinL(ByVal a As Long, ByVal b As Long) As Long
    If a < b Then MinL = a Else MinL = b
End Function

Public Function MaxL(ByVal a As Long, ByVal b As Long) As Long
    If a > b Then MaxL = a Else MaxL = b
End Function

' One line of text: no line breaks or tabs, single spaces, not longer than most
Public Function OneLine(ByVal s As String, ByVal most As Long) As String
    s = Replace(Replace(Replace(s, vbCr, " "), vbLf, " "), vbTab, " ")
    s = Replace(Replace(s, ChrW(160), " "), ChrW(12288), " ")
    Do While InStr(s, "  ") > 0
        s = Replace(s, "  ", " ")
    Loop
    OneLine = Trim$(Left$(Trim$(s), most))
End Function
