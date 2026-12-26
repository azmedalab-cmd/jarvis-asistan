# Velmor cursor guard: brings the person's own mouse cursors back when the device helper (devices.ps1) dies or hangs while
# the hand's ring is shown. Runs outside Velmor's process tree, touches nothing else and ends by itself.
param([Parameter(Mandatory)][int]$Helper, [Parameter(Mandatory)][string]$Name)
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.Win32.SafeHandles;

public static class Guard {
  [StructLayout(LayoutKind.Sequential)] struct ICON { public int icon, x, y; public IntPtr mask, color; }
  [StructLayout(LayoutKind.Sequential)] struct BITMAP { public int type, width, height, stride; public short planes, bits; public IntPtr data; }
  [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint action, uint n, IntPtr p, uint flags);
  [DllImport("user32.dll")] static extern bool SetSystemCursor(IntPtr c, uint id);
  [DllImport("user32.dll")] static extern IntPtr LoadCursor(IntPtr module, IntPtr id);
  [DllImport("user32.dll")] static extern IntPtr CopyIcon(IntPtr c);
  [DllImport("user32.dll")] static extern bool GetIconInfo(IntPtr c, out ICON i);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);
  [DllImport("gdi32.dll")] static extern int GetObject(IntPtr o, int size, out BITMAP b);
  [DllImport("kernel32.dll")] static extern bool SetProcessWorkingSetSize(IntPtr p, IntPtr min, IntPtr max);

  // Unused for this long the guard ends; the helper starts a new one when the hand is raised again.
  const int IDLE_MS = 120000;
  // The helper gives a sign of life every 0.4 s while the ring is shown.
  const int HUNG_MS = 2000;
  // Same list as in devices.ps1 (Ring).
  static readonly uint[] kinds = { 32512, 32513, 32649, 32514, 32650, 32648, 32642, 32643, 32644, 32645, 32646 };
  static readonly IntPtr[] kept = new IntPtr[kinds.Length];

  static int WidthOf(IntPtr c) {
    ICON i; BITMAP b;
    if (!GetIconInfo(c, out i)) return 0;
    int got = GetObject(i.color != IntPtr.Zero ? i.color : i.mask, Marshal.SizeOf(typeof(BITMAP)), out b);
    DeleteObject(i.mask); if (i.color != IntPtr.Zero) DeleteObject(i.color);
    return got == 0 ? 0 : b.width;
  }
  static void Arrow() {
    bool back = SystemParametersInfo(0x57, 0, IntPtr.Zero, 0);
    for (int i = 0; i < kinds.Length; i++)
      if (!back || WidthOf(LoadCursor(IntPtr.Zero, new IntPtr(kinds[i]))) != WidthOf(kept[i])) SetSystemCursor(CopyIcon(kept[i]), kinds[i]);
  }

  public static void Watch(int helper, string name) {
    using (var process = Process.GetProcessById(helper))
    using (var gone = new ManualResetEvent(false))
    using (var active = EventWaitHandle.OpenExisting(name + "-on"))
    using (var beat = EventWaitHandle.OpenExisting(name + "-beat")) {
      gone.SafeWaitHandle = new SafeWaitHandle(process.Handle, false);
      for (int i = 0; i < kinds.Length; i++) kept[i] = CopyIcon(LoadCursor(IntPtr.Zero, new IntPtr(kinds[i])));
      // Leftovers of an earlier crash in which the guard was killed too.
      SystemParametersInfo(0x57, 0, IntPtr.Zero, 0);
      using (var alive = new Mutex(true, name + "-alive")) {
        SetProcessWorkingSetSize(Process.GetCurrentProcess().Handle, new IntPtr(-1), new IntPtr(-1));
        while (true) {
          int first = WaitHandle.WaitAny(new WaitHandle[] { gone, active }, IDLE_MS);
          if (first == 0) { Arrow(); return; }
          if (first == WaitHandle.WaitTimeout) break;
          int next = WaitHandle.WaitAny(new WaitHandle[] { gone, beat }, HUNG_MS);
          if (next == 0) { Arrow(); return; }
          if (next == WaitHandle.WaitTimeout && active.WaitOne(0)) {
            Arrow();
            // Wait for the helper to wake up again.
            if (WaitHandle.WaitAny(new WaitHandle[] { gone, beat }) == 0) { Arrow(); return; }
          }
        }
      }
      // The hand may have been raised at the very moment the guard decided to leave.
      if (active.WaitOne(0)) Arrow();
    }
  }
}
'@
[Guard]::Watch($Helper, $Name)
