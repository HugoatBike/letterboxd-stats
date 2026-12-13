' Lance Letterboxd Stats dans sa propre fenêtre, sans console.
' Argument facultatif : --widget pour ouvrir seulement le widget.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir
mode = "--app"
If WScript.Arguments.Count > 0 Then
  If WScript.Arguments(0) = "--widget" Then mode = "--widget"
End If
On Error Resume Next
sh.Run "node """ & dir & "\server.mjs"" " & mode, 0, False
If Err.Number <> 0 Then
  MsgBox "Node.js est introuvable. Installe-le depuis https://nodejs.org puis relance.", 16, "Letterboxd Stats"
End If
