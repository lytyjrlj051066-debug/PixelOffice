Option Explicit
Dim shell, fs, base, mode, node, args, ticket
Set shell = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
base = fs.GetParentFolderName(WScript.ScriptFullName)
mode = "serve"
If WScript.Arguments.Count > 0 Then mode = WScript.Arguments(0)
If mode = "url" Then
  If WScript.Arguments.Count <> 2 Then WScript.Quit 3
  ticket = WScript.Arguments(1)
  Dim pattern
  Set pattern = New RegExp
  pattern.Pattern = "^[0-9]{13}\.[0-9a-f]{32}\.[0-9a-f]{64}$"
  If Not pattern.Test(ticket) Then WScript.Quit 3
  shell.Run "http://127.0.0.1:17641/#link=" & ticket, 1, False
  WScript.Quit 0
End If
node = shell.Environment("PROCESS")("PIXEL_OFFICE_NODE")
If Len(node) = 0 Then
  node = shell.ExpandEnvironmentStrings("%ProgramFiles%") & "\nodejs\node.exe"
  If Not fs.FileExists(node) Then
    node = shell.ExpandEnvironmentStrings("%USERPROFILE%") & "\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
  End If
End If
If Mid(node, 2, 2) <> ":\" Then WScript.Quit 4
If InStr(node, Chr(34)) Or InStr(node, "%") Then WScript.Quit 4
If Not fs.FileExists(node) Then WScript.Quit 4
If Not fs.FileExists(base & "\http.cjs") Then WScript.Quit 5
args = "--serve"
If mode = "open" Then args = "--open"
shell.CurrentDirectory = base
shell.Run Chr(34) & node & Chr(34) & " " & Chr(34) & base & "\http.cjs" & Chr(34) & " " & args, 0, False

