' Lance Letterboxd Stats dans sa propre fenêtre, sans console.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir
On Error Resume Next
sh.Run "node """ & dir & "\server.mjs"" --app", 0, False
If Err.Number <> 0 Then
  MsgBox "Node.js est introuvable. Installe-le depuis https://nodejs.org puis relance.", 16, "Letterboxd Stats"
End If
