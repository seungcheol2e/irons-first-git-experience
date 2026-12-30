Option Explicit
' A small backtracking matcher, so the sentence reader can use the very same patterns as the web app
' without VBScript (which newer Windows versions no longer have).
' Knows: plain characters  [sets]  ( )  (?: )  (?= )  (?! )  |  ?  *  +  {m,n}  lazy ?  ^  $  .  \d \s \S  \1 .. \9

Private Const opChar As Long = 1
Private Const opAny As Long = 2
Private Const opSet As Long = 3
Private Const opSplit As Long = 4
Private Const opJump As Long = 5
Private Const opSave As Long = 6
Private Const opStart As Long = 7
Private Const opStop As Long = 8
Private Const opBack As Long = 9
Private Const opAhead As Long = 10
Private Const opNotAhead As Long = 11
Private Const opDone As Long = 12
Private Const opHead As Long = 13        ' first instruction of a pattern: its number

Private pOp() As Long                    ' compiled patterns, one after another
Private pA() As Long
Private pB() As Long
Private pN As Long
Private sLo() As Long                    ' ranges of all sets
Private sHi() As Long
Private sN As Long
Private mAt As Collection                ' pattern key -> its first instruction
Private fTx(1 To 200) As String          ' for each pattern, the characters a match can begin with
Private fHow(1 To 200) As Long           ' 1: with any character, 2: at the beginning of the text
Private fN As Long
Private pat As String                    ' the pattern being compiled
Private ppos As Long
Private groups As Long

Private tx() As Long                     ' the text as character codes
Private txN As Long
Private txS As String
Private cap(0 To 39) As Long
Private bPc() As Long                    ' where to go back to
Private bAt() As Long
Private bN As Long
Private mEnd As Long
Private steps As Long

Public RxAt As Long                      ' the match: first character ...
Public RxEnd As Long                     ' ... and the one after the last

' Looks for the pattern stored under key, from position from on
Public Function RxFind(ByVal key As String, ByVal s As String, ByVal from As Long) As Boolean
    Dim pc As Long, i As Long, k As Long, may As Boolean
    pc = Program(key)
    SetText s
    For i = 0 To 39
        cap(i) = -1
    Next i
    steps = 0
    k = pA(pc)
    For i = from To txN + 1
        may = ((fHow(k) And 1) = 1 Or (i = 1 And fHow(k) = 2))
        If Not may And i <= txN Then may = (InStr(fTx(k), Mid$(s, i, 1)) > 0)
        If may Then
            bN = 0
            If Run(pc + 1, i) Then
                RxAt = i
                RxEnd = mEnd
                RxFind = True
                Exit Function
            End If
        End If
    Next i
End Function

' Collects the characters a match can begin with, so that most places need no real try
Private Sub Beginnings(ByVal k As Long, ByVal pc As Long)
    Dim i As Long, c As Long
    Select Case pOp(pc)
    Case opSplit
        Beginnings k, pc + pA(pc)
        Beginnings k, pc + pB(pc)
    Case opJump
        Beginnings k, pc + pA(pc)
    Case opSave
        Beginnings k, pc + 1
    Case opChar
        fTx(k) = fTx(k) & ChrW(pA(pc))
    Case opStart
        fHow(k) = fHow(k) Or 2           ' at the very beginning
    Case opSet
        If pB(pc) < 0 Then fHow(k) = fHow(k) Or 1
        For i = pA(pc) To pA(pc) + pB(pc) - 1
            If sHi(i) - sLo(i) > 40 Then
                fHow(k) = fHow(k) Or 1   ' too many: try everywhere
            Else
                For c = sLo(i) To sHi(i)
                    fTx(k) = fTx(k) & ChrW(c)
                Next c
            End If
        Next i
    Case Else
        fHow(k) = fHow(k) Or 1
    End Select
End Sub

Public Function RxTest(ByVal key As String, ByVal s As String) As Boolean
    RxTest = RxFind(key, s, 1)
End Function

' Group k of the last match ("" when it took no part)
Public Function RxG(ByVal k As Long) As String
    If cap(k * 2) > 0 And cap(k * 2 + 1) > 0 Then RxG = Mid$(txS, cap(k * 2), cap(k * 2 + 1) - cap(k * 2))
End Function

' s without the last match (a space stays in its place)
Public Function RxCut(ByVal s As String) As String
    RxCut = Left$(s, RxAt - 1) & " " & Mid$(s, RxEnd)
End Function

Private Sub SetText(ByVal s As String)
    Dim i As Long, c As Long
    If s = txS And txN > 0 Then Exit Sub
    txS = s
    txN = Len(s)
    ReDim tx(1 To txN + 1)
    For i = 1 To txN
        c = AscW(Mid$(s, i, 1))
        If c < 0 Then c = c + 65536
        tx(i) = c
    Next i
End Sub

' ---- compile ----
Private Function Program(ByVal key As String) As Long
    Dim start As Long
    If mAt Is Nothing Then
        Set mAt = New Collection
        ReDim pOp(0 To 999)
        ReDim pA(0 To 999)
        ReDim pB(0 To 999)
        ReDim sLo(0 To 299)
        ReDim sHi(0 To 299)
        ReDim bPc(0 To 499)
        ReDim bAt(0 To 499)
        pN = 1
        sN = 0
        fN = 0
        For start = 1 To UBound(fTx)
            fTx(start) = ""
            fHow(start) = 0
        Next start
        start = 0
    End If
    On Error Resume Next
    start = mAt.Item(key)
    On Error GoTo 0
    If start = 0 Then
        start = pN
        pat = RawText(key)
        ppos = 1
        groups = 0
        fN = fN + 1
        Emit opHead, fN, 0
        ParseAlt
        If ppos <= Len(pat) Then Err.Raise 5, , "pattern " & key
        Emit opDone, 0, 0
        Beginnings fN, start + 1
        mAt.Add CLng(start), key
    End If
    Program = start
End Function

Private Sub Emit(ByVal op As Long, ByVal a As Long, ByVal b As Long)
    If pN > UBound(pOp) Then
        ReDim Preserve pOp(0 To pN + 999)
        ReDim Preserve pA(0 To pN + 999)
        ReDim Preserve pB(0 To pN + 999)
    End If
    pOp(pN) = op
    pA(pN) = a
    pB(pN) = b
    pN = pN + 1
End Sub

' Moves everything from at one place down (jumps are relative, so they stay right)
Private Sub MakeRoom(ByVal at As Long)
    Dim i As Long
    Emit 0, 0, 0
    For i = pN - 1 To at + 1 Step -1
        pOp(i) = pOp(i - 1)
        pA(i) = pA(i - 1)
        pB(i) = pB(i - 1)
    Next i
End Sub

Private Sub PutSplit(ByVal at As Long, ByVal first As Long, ByVal other As Long, ByVal lazy As Boolean)
    pOp(at) = opSplit
    If lazy Then
        pA(at) = other
        pB(at) = first
    Else
        pA(at) = first
        pB(at) = other
    End If
End Sub

Private Function Look(ByVal n As Long) As String
    Look = Mid$(pat, ppos, n)
End Function

Private Sub ParseAlt()
    Dim start As Long, j As Long
    start = pN
    ParseSeq
    If Look(1) = "|" Then
        ppos = ppos + 1
        MakeRoom start
        Emit opJump, 0, 0
        j = pN - 1
        PutSplit start, 1, pN - start, False
        ParseAlt
        pA(j) = pN - j
    End If
End Sub

Private Sub ParseSeq()
    Dim atom As Long
    Do While ppos <= Len(pat)
        If Look(1) = "|" Or Look(1) = ")" Then Exit Do
        atom = pN
        ParseAtom
        ParseCount atom
    Loop
End Sub

Private Sub ParseAtom()
    Dim c As String, at As Long, g As Long
    c = Look(1)
    Select Case c
    Case "("
        If Look(3) = "(?:" Then
            ppos = ppos + 3
            ParseAlt
        ElseIf Look(3) = "(?=" Or Look(3) = "(?!" Then
            at = pN
            If Look(3) = "(?=" Then g = opAhead Else g = opNotAhead
            Emit g, 0, 0
            ppos = ppos + 3
            ParseAlt
            Emit opDone, 0, 0
            pA(at) = pN - at
        Else
            groups = groups + 1
            g = groups
            ppos = ppos + 1
            Emit opSave, g * 2, 0
            ParseAlt
            Emit opSave, g * 2 + 1, 0
        End If
        ppos = ppos + 1                  ' the closing )
    Case "["
        ParseSet
    Case "."
        Emit opAny, 0, 0
        ppos = ppos + 1
    Case "^"
        Emit opStart, 0, 0
        ppos = ppos + 1
    Case "$"
        Emit opStop, 0, 0
        ppos = ppos + 1
    Case "\"
        c = Mid$(pat, ppos + 1, 1)
        ppos = ppos + 2
        at = sN
        Select Case c
        Case "d"
            AddDigits
            Emit opSet, at, sN - at
        Case "s"
            AddSpaces
            Emit opSet, at, sN - at
        Case "S"
            AddSpaces
            Emit opSet, at, at - sN
        Case "1" To "9"
            Emit opBack, CLng(c), 0
        Case Else
            Emit opChar, Code(c), 0
        End Select
    Case Else
        Emit opChar, Code(c), 0
        ppos = ppos + 1
    End Select
End Sub

Private Function Code(ByVal c As String) As Long
    Code = AscW(c)
    If Code < 0 Then Code = Code + 65536
End Function

Private Sub AddRange(ByVal lo As Long, ByVal hi As Long)
    If sN > UBound(sLo) Then
        ReDim Preserve sLo(0 To sN + 299)
        ReDim Preserve sHi(0 To sN + 299)
    End If
    sLo(sN) = lo
    sHi(sN) = hi
    sN = sN + 1
End Sub

Private Sub AddDigits()
    AddRange 48, 57
End Sub

Private Sub AddSpaces()
    AddRange 32, 32
    AddRange 9, 13
    AddRange 160, 160
    AddRange 8192, 8202
    AddRange 8232, 8233
    AddRange 8239, 8239
    AddRange 12288, 12288
    AddRange 65279, 65279
End Sub

Private Sub ParseSet()
    Dim at As Long, c As String, lo As Long, neg As Boolean
    at = sN
    ppos = ppos + 1
    If Look(1) = "^" Then
        neg = True
        ppos = ppos + 1
    End If
    Do While ppos <= Len(pat) And Look(1) <> "]"
        c = Look(1)
        If c = "\" Then
            c = Mid$(pat, ppos + 1, 1)
            ppos = ppos + 2
            If c = "d" Then
                AddDigits
                c = ""
            ElseIf c = "s" Then
                AddSpaces
                c = ""
            End If
        Else
            ppos = ppos + 1
        End If
        If c <> "" Then
            lo = Code(c)
            If Look(1) = "-" And Mid$(pat, ppos + 1, 1) <> "]" Then
                AddRange lo, Code(Mid$(pat, ppos + 1, 1))
                ppos = ppos + 2
            Else
                AddRange lo, lo
            End If
        End If
    Loop
    ppos = ppos + 1
    lo = sN - at
    If neg Then lo = -lo                 ' a negative count = everything but these
    Emit opSet, at, lo
End Sub

Private Sub ParseCount(ByVal atom As Long)
    Dim c As String, lo As Long, hi As Long, lazy As Boolean, size As Long, i As Long, k As Long, p As Long, v As Variant
    Dim kOp() As Long, kA() As Long, kB() As Long
    c = Look(1)
    Select Case c
    Case "?"
        hi = 1
    Case "*"
        hi = -1
    Case "+"
        lo = 1
        hi = -1
    Case "{"
        p = InStr(ppos, pat, "}")
        v = Split(Mid$(pat, ppos + 1, p - ppos - 1), ",")
        lo = CLng(v(0))
        If UBound(v) > 0 Then hi = CLng(v(1)) Else hi = lo
        ppos = p
    Case Else
        Exit Sub
    End Select
    ppos = ppos + 1
    If Look(1) = "?" Then
        lazy = True
        ppos = ppos + 1
    End If
    size = pN - atom
    If hi < 0 Then
        If lo = 0 Then
            MakeRoom atom
            PutSplit atom, 1, size + 2, lazy
            Emit opJump, -(size + 1), 0
        Else
            Emit opSplit, 0, 0
            PutSplit pN - 1, -size, 1, lazy
        End If
        Exit Sub
    End If
    ReDim kOp(0 To size)
    ReDim kA(0 To size)
    ReDim kB(0 To size)
    For i = 0 To size - 1
        kOp(i) = pOp(atom + i)
        kA(i) = pA(atom + i)
        kB(i) = pB(atom + i)
    Next i
    pN = atom
    For k = 1 To hi
        If k > lo Then
            Emit opSplit, 0, 0
            PutSplit pN - 1, 1, size + 1, lazy
        End If
        For i = 0 To size - 1
            Emit kOp(i), kA(i), kB(i)
        Next i
    Next k
End Sub

' ---- match ----
Private Sub Remember(ByVal pc As Long, ByVal at As Long)
    If bN > UBound(bPc) Then
        ReDim Preserve bPc(0 To bN + 499)
        ReDim Preserve bAt(0 To bN + 499)
    End If
    bPc(bN) = pc
    bAt(bN) = at
    bN = bN + 1
End Sub

Private Function InSet(ByVal c As Long, ByVal first As Long, ByVal count As Long) As Boolean
    Dim i As Long
    For i = first To first + Abs(count) - 1
        If c >= sLo(i) Then
            If c <= sHi(i) Then
                InSet = (count > 0)
                Exit Function
            End If
        End If
    Next i
    InSet = (count < 0)
End Function

Private Function Run(ByVal pc As Long, ByVal at As Long) As Boolean
    Dim floor As Long, ok As Boolean, i As Long, k As Long, n As Long
    floor = bN
    Do
        steps = steps + 1
        If steps > 400000 Then Exit Function
        ok = False
        Select Case pOp(pc)
        Case opChar
            If at <= txN Then ok = (tx(at) = pA(pc))
            If ok Then
                at = at + 1
                pc = pc + 1
            End If
        Case opSet
            If at <= txN Then ok = InSet(tx(at), pA(pc), pB(pc))
            If ok Then
                at = at + 1
                pc = pc + 1
            End If
        Case opSplit
            Remember pc + pB(pc), at
            pc = pc + pA(pc)
            ok = True
        Case opJump
            pc = pc + pA(pc)
            ok = True
        Case opSave
            k = pA(pc)
            Remember -1 - k, cap(k)
            cap(k) = at
            pc = pc + 1
            ok = True
        Case opAny
            If at <= txN Then
                at = at + 1
                pc = pc + 1
                ok = True
            End If
        Case opStart
            ok = (at = 1)
            If ok Then pc = pc + 1
        Case opStop
            ok = (at = txN + 1)
            If ok Then pc = pc + 1
        Case opBack
            k = pA(pc) * 2
            ok = True
            If cap(k) > 0 And cap(k + 1) > 0 Then
                n = cap(k + 1) - cap(k)
                If at + n - 1 > txN Then
                    ok = False
                Else
                    For i = 0 To n - 1
                        If tx(cap(k) + i) <> tx(at + i) Then ok = False
                    Next i
                End If
                If ok Then at = at + n
            End If
            If ok Then pc = pc + 1
        Case opAhead, opNotAhead
            n = bN
            ok = Run(pc + 1, at)
            bN = n
            If pOp(pc) = opNotAhead Then ok = Not ok
            If ok Then pc = pc + pA(pc)
        Case opDone
            mEnd = at
            Run = True
            Exit Function
        End Select
        If Not ok Then
            Do
                If bN = floor Then Exit Function
                bN = bN - 1
                If bPc(bN) >= 0 Then Exit Do
                cap(-1 - bPc(bN)) = bAt(bN)
            Loop
            pc = bPc(bN)
            at = bAt(bN)
        End If
    Loop
End Function
