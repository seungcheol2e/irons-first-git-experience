Option Explicit
' The .csv file that goes between this workbook and the web app: UTF-8, names in the first line, one item per line.
' Files that were opened and saved in Excel (other date shapes, the Korean code page, tabs or semicolons) are read too.

Public InNew As Long                     ' what the last import did
Public InChanged As Long
Public InSame As Long
Public InBad As Long

' All items as the text of such a file
Public Function FileText() As String
    Dim ix() As Long, a() As Double, b() As Double, out() As String, k As Long, i As Long, c As Long, s As String
    ReDim a(1 To MaxL(ItN, 1))
    ReDim b(1 To MaxL(ItN, 1))
    ReDim out(0 To ItN + 1)
    For i = 1 To ItN
        a(i) = CDbl(It(i).d1) * 10000# + It(i).t1
        b(i) = It(i).row
    Next i
    SortIndex a, b, ix, ItN
    s = Replace(RawText("heads"), "|", ",")
    out(0) = Replace(s, "," & Piece("heads", 3) & ",", "," & RawText("head.color") & "," & Piece("heads", 3) & ",")
    For k = 1 To ItN
        i = ix(k)
        c = CatNo(It(i).cat)
        If It(i).todo Then s = Msg("kind.todo") Else s = Msg("kind.event")
        s = s & "," & Quoted(It(i).title) & "," & Quoted(CatName(c)) & "," & Quoted(CatColor(c)) & ","
        If It(i).allDay And Not It(i).todo Then s = s & "Y"
        s = s & "," & Iso(It(i).d1) & "," & HM(It(i).t1) & ","
        If Not It(i).todo Then s = s & Iso(It(i).d2)
        s = s & "," & HM(It(i).t2) & ","
        If It(i).rep > 0 Then s = s & Piece("repeats", It(i).rep - 1)
        s = s & "," & DayLetters(It(i).days) & "," & Iso(It(i).till) & "," & IsoDays(It(i).skip) & "," & Quoted(It(i).place) & "," & Quoted(It(i).memo)
        out(k) = s & "," & IsoDays(It(i).done) & "," & It(i).id & "," & StampText(It(i).stamp)
    Next k
    out(ItN + 1) = ""
    FileText = Join(out, vbCrLf)
End Function

Private Function Quoted(ByVal s As String) As String
    s = Guarded(s)
    If InStr(s, """") + InStr(s, ",") + InStr(s, vbLf) + InStr(s, vbCr) > 0 Then s = """" & Replace(s, """", """""") & """"
    Quoted = s
End Function

Private Function StampText(ByVal t As Double) As String
    Dim n As Long
    If t < 367 Then t = AppNow()
    n = CLng(Int((t - Int(t)) * 86400# + 0.5))
    If n > 86399 Then n = 86399
    StampText = Iso(CLng(Int(t))) & " " & HM(n \ 60) & ":" & Format$(n Mod 60, "00")
End Function

' ---- text <-> bytes ----
Public Sub WriteFile(ByVal path As String, ByVal s As String)
    Dim b() As Byte, h As Integer
    ToUtf8 s, b
    h = FreeFile
    If Dir$(path) <> "" Then Kill path
    Open path For Binary Access Write As #h
    Put #h, 1, b
    Close #h
End Sub

Private Sub ToUtf8(ByVal s As String, ByRef b() As Byte)
    Dim i As Long, n As Long, c As Long, d As Long
    ReDim b(0 To Len(s) * 3 + 3)
    b(0) = 239                           ' the mark by which Excel knows UTF-8
    b(1) = 187
    b(2) = 191
    n = 3
    i = 1
    Do While i <= Len(s)
        c = AscW(Mid$(s, i, 1))
        If c < 0 Then c = c + 65536
        If c >= 55296 And c < 56320 And i < Len(s) Then           ' two halves of one sign (emoji)
            d = AscW(Mid$(s, i + 1, 1))
            If d < 0 Then d = d + 65536
            c = (c - 55296) * 1024 + (d - 56320) + 65536
            i = i + 1
        End If
        If c < 128 Then
            b(n) = c
            n = n + 1
        ElseIf c < 2048 Then
            b(n) = 192 + c \ 64
            b(n + 1) = 128 + c Mod 64
            n = n + 2
        ElseIf c < 65536 Then
            b(n) = 224 + c \ 4096
            b(n + 1) = 128 + (c \ 64) Mod 64
            b(n + 2) = 128 + c Mod 64
            n = n + 3
        Else
            b(n) = 240 + c \ 262144
            b(n + 1) = 128 + (c \ 4096) Mod 64
            b(n + 2) = 128 + (c \ 64) Mod 64
            b(n + 3) = 128 + c Mod 64
            n = n + 4
        End If
        i = i + 1
    Loop
    ReDim Preserve b(0 To n - 1)
End Sub

Public Function ReadFile(ByVal path As String) As String
    Dim b() As Byte, h As Integer, n As Long
    h = FreeFile
    Open path For Binary Access Read As #h
    n = LOF(h)
    If n > 0 Then
        ReDim b(0 To n - 1)
        Get #h, 1, b
    End If
    Close #h
    If n > 0 Then ReadFile = FromBytes(b, n)
End Function

Private Function FromBytes(ByRef b() As Byte, ByVal n As Long) As String
    Dim s As String, i As Long, k As Long, c As Long, more As Long, j As Long, low As Long
    s = Space$(n + 1)
    If n > 1 Then
        If b(0) = 255 And b(1) = 254 Then                         ' "Unicode text"
            For i = 2 To n - 2 Step 2
                k = k + 1
                Mid$(s, k, 1) = ChrW(b(i) + b(i + 1) * 256&)
            Next i
            FromBytes = Left$(s, k)
            Exit Function
        End If
    End If
    If n > 2 Then
        If b(0) = 239 And b(1) = 187 And b(2) = 191 Then i = 3
    End If
    Do While i < n
        c = b(i)
        If c < 128 Then
            more = 0
        ElseIf c >= 194 And c < 224 Then
            more = 1
            c = c - 192
            low = 128
        ElseIf c >= 224 And c < 240 Then
            more = 2
            c = c - 224
            low = 2048
        ElseIf c >= 240 And c < 245 Then
            more = 3
            c = c - 240
            low = 65536
        Else
            FromBytes = OldKorean(b)
            Exit Function
        End If
        If i + more >= n Then
            FromBytes = OldKorean(b)
            Exit Function
        End If
        For j = 1 To more
            If b(i + j) < 128 Or b(i + j) > 191 Then
                FromBytes = OldKorean(b)
                Exit Function
            End If
            c = c * 64 + b(i + j) - 128
        Next j
        If more > 0 And c < low Then
            FromBytes = OldKorean(b)
            Exit Function
        End If
        i = i + more + 1
        k = k + 1
        If c < 65536 Then
            Mid$(s, k, 1) = ChrW(c)
        Else
            Mid$(s, k, 1) = ChrW(55296 + (c - 65536) \ 1024)
            k = k + 1
            Mid$(s, k, 1) = ChrW(56320 + (c - 65536) Mod 1024)
        End If
    Loop
    FromBytes = Left$(s, k)
End Function

' Not UTF-8: the code page of Korean Windows
Private Function OldKorean(ByRef b() As Byte) As String
    OldKorean = StrConv(b, vbUnicode, 1042)
End Function

' ---- reading a file into the schedule ---- False: it is not a schedule file
Public Function ImportText(ByVal s As String) As Boolean
    Dim f(1 To 17) As Variant, cell() As String, col(1 To 18) As Long, sep As String, first As String, at As Long, n As Long, k As Long, c As Long
    Dim ids As Collection, have As Collection, i As Long, was As Long, key As String, color As String, full As Boolean
    InNew = 0
    InChanged = 0
    InSame = 0
    InBad = 0
    s = Replace(Replace(s, vbCrLf, vbLf), vbCr, vbLf)
    If s = "" Then Exit Function
    first = Left$(s, InStr(s & vbLf, vbLf) - 1)
    sep = ","
    If UBound(Split(first, vbTab)) > UBound(Split(first, sep)) Then sep = vbTab
    If UBound(Split(first, ";")) > UBound(Split(first, sep)) Then sep = ";"
    at = 1
    n = NextRow(s, at, sep, cell)
    For c = 0 To n - 1
        key = Replace(Trim$(cell(c)), " ", "")
        k = PieceNo("heads", key) + 1
        If key = RawText("head.color") Then k = 18
        If k > 0 Then col(k) = c + 1
    Next c
    If col(2) = 0 Or col(5) = 0 Then Exit Function
    ImportText = True
    EndSample
    StartChange
    Set ids = New Collection
    Set have = New Collection
    For i = 1 To ItN
        Note ids, It(i).id, i
        Note have, ContentKey(i), i
    Next i
    Do While at <= Len(s)
        n = NextRow(s, at, sep, cell)
        full = False
        For c = 0 To n - 1
            If Trim$(cell(c)) <> "" Then full = True
        Next c
        If full Then
            For k = 1 To 17
                f(k) = ""
                If col(k) > 0 And col(k) <= n Then f(k) = cell(col(k) - 1)
            Next k
            color = ""
            If col(18) > 0 And col(18) <= n Then color = Trim$(cell(col(18) - 1))
            If InStr("|" & RawText("colors"), "|" & color & "=") = 0 Then color = ""
            Blank READ1
            If FromCells(f, READ1, color) Then
                If It(READ1).stamp = 0 Then It(READ1).stamp = AppNow()
                was = Known(ids, It(READ1).id)
                If was > 0 Then
                    If It(READ1).stamp > It(was).stamp + 0.999 / 86400# Then      ' the later one wins
                        StoreKeep was
                        Fill READ1, was
                        StoreItem was
                        InChanged = InChanged + 1
                    Else
                        InSame = InSame + 1
                    End If
                ElseIf Known(have, ContentKey(READ1)) > 0 Then
                    InSame = InSame + 1
                Else
                    i = NewSlot()
                    Fill READ1, i
                    It(i).id = It(READ1).id
                    StoreNew i
                    Note ids, It(i).id, i
                    Note have, ContentKey(i), i
                    InNew = InNew + 1
                End If
            Else
                InBad = InBad + 1
            End If
        End If
    Loop
End Function

Private Function ContentKey(ByVal i As Long) As String
    ContentKey = IIf(It(i).todo, "t|", "e|") & It(i).title & "|" & CStr(It(i).d1) & "|" & CStr(It(i).t1) & "|" & CStr(It(i).rep)
End Function

Private Sub Note(ByVal list As Collection, ByVal key As String, ByVal i As Long)
    If Known(list, key) = 0 Then list.Add CLng(i), key
End Sub

Private Function Known(ByVal list As Collection, ByVal key As String) As Long
    On Error Resume Next
    Known = list.Item(key)
    On Error GoTo 0
End Function

' The cells of the line that begins at at -> cell(0 ...), and how many. at moves on to the next line
Private Function NextRow(ByRef s As String, ByRef at As Long, ByVal sep As String, ByRef cell() As String) As Long
    Dim n As Long, p As Long, q As Long, e As Long
    ReDim cell(0 To 39)
    Do
        If n > UBound(cell) Then
            ReDim Preserve cell(0 To n + 40)
        End If
        If Mid$(s, at, 1) = """" Then
            at = at + 1
            Do
                q = InStr(at, s, """")
                If q = 0 Then q = Len(s) + 1
                cell(n) = cell(n) & Mid$(s, at, q - at)
                at = q + 1
                If Mid$(s, at, 1) <> """" Then Exit Do
                cell(n) = cell(n) & """"
                at = at + 1
            Loop
        End If
        p = InStr(at, s, sep)            ' up to the next separator or line end
        If p = 0 Then p = Len(s) + 1
        e = InStr(at, s, vbLf)
        If e = 0 Then e = Len(s) + 1
        If p < e Then
            cell(n) = cell(n) & Mid$(s, at, p - at)
            at = p + 1
            n = n + 1
        Else
            cell(n) = cell(n) & Mid$(s, at, e - at)
            at = e + 1
            Exit Do
        End If
    Loop
    NextRow = n + 1
End Function
