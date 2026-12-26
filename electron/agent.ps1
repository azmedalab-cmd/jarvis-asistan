# Velmor Windows helper. Reads one JSON request per line from stdin, writes one JSON reply per line.
# Only the fixed commands below exist; request values are never executed as code.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$source = @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int RegisterControlChangeNotify(IntPtr p);
  int UnregisterControlChangeNotify(IntPtr p);
  int GetChannelCount(out int c);
  int SetMasterVolumeLevel(float db, IntPtr ctx);
  int SetMasterVolumeLevelScalar(float level, IntPtr ctx);
  int GetMasterVolumeLevel(out float db);
  int GetMasterVolumeLevelScalar(out float level);
  int SetChannelVolumeLevel(uint ch, float db, IntPtr ctx);
  int SetChannelVolumeLevelScalar(uint ch, float level, IntPtr ctx);
  int GetChannelVolumeLevel(uint ch, out float db);
  int GetChannelVolumeLevelScalar(uint ch, out float level);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, IntPtr ctx);
  int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int EnumAudioEndpoints(int flow, int state, out IntPtr devices);
  int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator { }

public static class Native {
  static IAudioEndpointVolume Endpoint() {
    IMMDevice device;
    Marshal.ThrowExceptionForHR(((IMMDeviceEnumerator)new MMDeviceEnumerator()).GetDefaultAudioEndpoint(0, 1, out device));
    Guid id = typeof(IAudioEndpointVolume).GUID;
    object o;
    Marshal.ThrowExceptionForHR(device.Activate(ref id, 23, IntPtr.Zero, out o));
    return (IAudioEndpointVolume)o;
  }
  public static float Volume {
    get { float v; Marshal.ThrowExceptionForHR(Endpoint().GetMasterVolumeLevelScalar(out v)); return v; }
    set { Marshal.ThrowExceptionForHR(Endpoint().SetMasterVolumeLevelScalar(value, IntPtr.Zero)); }
  }
  public static bool Mute {
    get { bool m; Marshal.ThrowExceptionForHR(Endpoint().GetMute(out m)); return m; }
    set { Marshal.ThrowExceptionForHR(Endpoint().SetMute(value, IntPtr.Zero)); }
  }

  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Key(byte vk) { keybd_event(vk, 0, 1, UIntPtr.Zero); keybd_event(vk, 0, 3, UIntPtr.Zero); }

  delegate bool EnumProc(IntPtr hwnd, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int v, int size);
  [DllImport("user32.dll")] public static extern bool LockWorkStation();
  [DllImport("powrprof.dll")] public static extern uint PowerSetActiveOverlayScheme(Guid scheme);

  [DllImport("powrprof.dll")] static extern uint PowerGetActualOverlayScheme(out Guid scheme);
  public static string Overlay { get { Guid g; return PowerGetActualOverlayScheme(out g) == 0 ? g.ToString() : Guid.Empty.ToString(); } }

  public class Win { public string hwnd; public uint pid; public string title; }
  public static List<Win> Windows() {
    var list = new List<Win>();
    EnumWindows((h, l) => {
      int cloaked;
      if (!IsWindowVisible(h)) return true;
      if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
      var s = new StringBuilder(512);
      if (GetWindowText(h, s, 512) == 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      list.Add(new Win { hwnd = h.ToInt64().ToString(), pid = pid, title = s.ToString() });
      return true;
    }, IntPtr.Zero);
    return list;
  }
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(POINT p, uint flags);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO i);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int size; public RECT all, work; public uint flags; }

  // Centers the window on the monitor that contains (x, y), in physical pixels. A maximized window stays maximized.
  public static bool Move(long hwnd, int x, int y) {
    IntPtr h = new IntPtr(hwnd);
    IntPtr old = SetThreadDpiAwarenessContext(new IntPtr(-4));
    try {
      IntPtr target = MonitorFromPoint(new POINT { X = x, Y = y }, 2);
      if (IsIconic(h)) ShowWindow(h, 9);
      if (MonitorFromWindow(h, 2) == target) return true;
      var info = new MONITORINFO(); info.size = Marshal.SizeOf(typeof(MONITORINFO));
      if (!GetMonitorInfo(target, ref info)) return false;
      bool zoomed = IsZoomed(h);
      if (zoomed) ShowWindow(h, 9);
      int width = info.work.R - info.work.L, height = info.work.B - info.work.T;
      // Twice: the first move can rescale the window for the new monitor, the second centers the final size.
      for (int i = 0; i < 2; i++) {
        RECT r;
        if (!GetWindowRect(h, out r)) return false;
        int w = Math.Min(r.R - r.L, width), hh = Math.Min(r.B - r.T, height);
        SetWindowPos(h, IntPtr.Zero, info.work.L + (width - w) / 2, info.work.T + (height - hh) / 2, w, hh, 0x0014);
      }
      if (zoomed) ShowWindow(h, 3);
      return MonitorFromWindow(h, 2) == target;
    } finally { SetThreadDpiAwarenessContext(old); }
  }

  [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr h, ref PLACEMENT p);
  [DllImport("user32.dll")] static extern bool SetWindowPlacement(IntPtr h, ref PLACEMENT p);
  [DllImport("dwmapi.dll", EntryPoint = "DwmGetWindowAttribute")] static extern int DwmFrame(IntPtr h, int attr, out RECT r, int size);
  [StructLayout(LayoutKind.Sequential)] struct PLACEMENT { public int size, flags, show; public POINT min, max; public RECT normal; }

  public class Placed { public string hwnd, title, state; public uint pid; public int mx, my; public double x, y, w, h; public int[] place; }
  // Where every window is: its share of the usable area of its monitor, and the raw placement for going back.
  public static List<Placed> Placements() {
    var list = new List<Placed>();
    IntPtr old = SetThreadDpiAwarenessContext(new IntPtr(-4));
    try {
      foreach (var win in Windows()) {
        IntPtr h = new IntPtr(long.Parse(win.hwnd));
        var p = new PLACEMENT(); p.size = Marshal.SizeOf(typeof(PLACEMENT));
        var info = new MONITORINFO(); info.size = Marshal.SizeOf(typeof(MONITORINFO));
        RECT r;
        IntPtr monitor = MonitorFromWindow(h, 2);
        if (!GetMonitorInfo(monitor, ref info)) continue;
        // The placement is read and given back in the units of the window itself (see Place).
        SetThreadDpiAwarenessContext(GetWindowDpiAwarenessContext(h));
        bool known = GetWindowPlacement(h, ref p);
        MONITORINFO own = InfoOf(monitor);
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        if (!known) continue;
        RECT work = info.work;
        if (IsIconic(h) || DwmFrame(h, 9, out r, 16) != 0) { r = p.normal; work = own.work; }
        double W = work.R - work.L, H = work.B - work.T;
        list.Add(new Placed {
          hwnd = win.hwnd, title = win.title, pid = win.pid, state = IsIconic(h) ? "min" : IsZoomed(h) ? "max" : "normal",
          mx = (info.all.L + info.all.R) / 2, my = (info.all.T + info.all.B) / 2,
          x = Share(r.L - work.L, W), y = Share(r.T - work.T, H), w = Share(r.R - r.L, W), h = Share(r.B - r.T, H),
          place = new int[] { p.flags, p.show, p.min.X, p.min.Y, p.max.X, p.max.Y, p.normal.L, p.normal.T, p.normal.R, p.normal.B }
        });
      }
    } finally { SetThreadDpiAwarenessContext(old); }
    return list;
  }
  static double Share(double part, double all) { return Math.Round(Math.Max(0, Math.Min(1, part / all)), 4); }

  [DllImport("user32.dll")] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr h);
  // Puts the visible frame of the window on a share of the monitor that contains (x, y). Windows draws an invisible border around it.
  // The rectangle is given in the units of the window itself: Windows converts every corner on its own, so an old program next to
  // a monitor with another scale would get a wrong size.
  public static bool Place(long hwnd, int x, int y, double[] s) {
    IntPtr h = new IntPtr(hwnd);
    IntPtr old = SetThreadDpiAwarenessContext(new IntPtr(-4));
    try {
      IntPtr monitor = MonitorFromPoint(new POINT { X = x, Y = y }, 2);
      if (IsIconic(h) || IsZoomed(h)) ShowWindow(h, 9);
      bool ok = false;
      // Twice: the first move can rescale the window for the new monitor.
      for (int i = 0; i < 2; i++) {
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        double[] b = Border(h);
        SetThreadDpiAwarenessContext(GetWindowDpiAwarenessContext(h));
        MONITORINFO info = InfoOf(monitor), now = InfoOf(MonitorFromWindow(h, 2));
        double W = info.work.R - info.work.L, H = info.work.B - info.work.T, unit = now.all.R - now.all.L;
        int l = (int)Math.Round(s[0] * W - b[0] * unit), t = (int)Math.Round(s[1] * H - b[1] * unit);
        int r = (int)Math.Round((s[0] + s[2]) * W + b[2] * unit), d = (int)Math.Round((s[1] + s[3]) * H + b[3] * unit);
        ok = SetWindowPos(h, IntPtr.Zero, info.work.L + l, info.work.T + t, r - l, d - t, 0x0010);
      }
      return ok;
    } finally { SetThreadDpiAwarenessContext(old); }
  }
  static MONITORINFO InfoOf(IntPtr monitor) {
    var info = new MONITORINFO(); info.size = Marshal.SizeOf(typeof(MONITORINFO));
    GetMonitorInfo(monitor, ref info);
    return info;
  }
  // Invisible border on each side as a share of the width of the monitor. Right after a move the visible frame is still
  // the old one; it counts once two readings agree.
  static double[] Border(IntPtr h) {
    int[] last = null;
    var info = InfoOf(MonitorFromWindow(h, 2));
    double width = Math.Max(1, info.all.R - info.all.L);
    for (int i = 0; i < 20; i++) {
      RECT all, seen;
      if (!GetWindowRect(h, out all) || DwmFrame(h, 9, out seen, 16) != 0) break;
      int[] b = { seen.L - all.L, seen.T - all.T, all.R - seen.R, all.B - seen.B };
      bool good = true;
      for (int k = 0; k < 4; k++) if (b[k] < 0 || b[k] > 40 || last == null || last[k] != b[k]) good = false;
      if (good) return new double[] { b[0] / width, b[1] / width, b[2] / width, b[3] / width };
      last = b;
      System.Threading.Thread.Sleep(20);
    }
    return new double[4];
  }
  public static bool ShowAs(long hwnd, int x, int y, string state) {
    IntPtr h = new IntPtr(hwnd);
    if (state == "min") { ShowWindow(h, 7); return IsIconic(h); }
    if (state == "normal") { ShowWindow(h, 9); return !IsIconic(h) && !IsZoomed(h); }
    IntPtr old = SetThreadDpiAwarenessContext(new IntPtr(-4));
    IntPtr target = MonitorFromPoint(new POINT { X = x, Y = y }, 2);
    bool there = MonitorFromWindow(h, 2) == target;
    SetThreadDpiAwarenessContext(old);
    if (!there) Move(hwnd, x, y);
    ShowWindow(h, 3);
    return IsZoomed(h);
  }
  public static bool Unplace(long hwnd, int[] v) {
    IntPtr old = SetThreadDpiAwarenessContext(GetWindowDpiAwarenessContext(new IntPtr(hwnd)));
    try {
      var p = new PLACEMENT(); p.size = Marshal.SizeOf(typeof(PLACEMENT));
      p.flags = v[0]; p.show = v[1] == 2 ? 7 : v[1] == 3 ? 3 : 4;
      p.min = new POINT { X = v[2], Y = v[3] }; p.max = new POINT { X = v[4], Y = v[5] };
      p.normal = new RECT { L = v[6], T = v[7], R = v[8], B = v[9] };
      IntPtr h = new IntPtr(hwnd);
      // A maximised window first goes back to its last place; only the second call moves it.
      if (IsZoomed(h) && p.show == 4) SetWindowPlacement(h, ref p);
      return SetWindowPlacement(h, ref p);
    } finally { SetThreadDpiAwarenessContext(old); }
  }

  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, IntPtr w, string l, uint flags, uint ms, out IntPtr result);
  // Tells open windows that the colours of Windows have changed.
  public static void ThemeChanged() { IntPtr r; SendMessageTimeout(new IntPtr(0xffff), 0x001A, IntPtr.Zero, "ImmersiveColorSet", 2, 500, out r); }

  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr p, uint flags, StringBuilder s, ref int n);

  public class FrontWin { public uint pid; public string path = "", title = ""; public bool full, exclusive; }
  // The window in front. "full" means it covers the whole monitor including the taskbar; the desktop itself does not count.
  public static FrontWin Front() {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return null;
    var f = new FrontWin();
    GetWindowThreadProcessId(h, out f.pid);
    var s = new StringBuilder(512);
    GetWindowText(h, s, 512); f.title = s.ToString();
    GetClassName(h, s, 512); string kind = s.ToString();
    IntPtr p = OpenProcess(0x1000, false, f.pid);
    if (p != IntPtr.Zero) {
      var name = new StringBuilder(1024); int n = 1024;
      if (QueryFullProcessImageName(p, 0, name, ref n)) f.path = name.ToString();
      CloseHandle(p);
    }
    IntPtr old = SetThreadDpiAwarenessContext(new IntPtr(-4));
    try {
      RECT r; var info = new MONITORINFO(); info.size = Marshal.SizeOf(typeof(MONITORINFO));
      f.full = kind != "Progman" && kind != "WorkerW" && !IsZoomed(h) && GetWindowRect(h, out r) && GetMonitorInfo(MonitorFromWindow(h, 2), ref info)
        && r.L <= info.all.L && r.T <= info.all.T && r.R >= info.all.R && r.B >= info.all.B;
    } finally { SetThreadDpiAwarenessContext(old); }
    int state;
    f.exclusive = f.full && SHQueryUserNotificationState(out state) == 0 && state == 3;
    return f;
  }
  [StructLayout(LayoutKind.Sequential)] struct BININFO { public int size; public long bytes; public long items; }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHQueryRecycleBin(string root, ref BININFO info);
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHEmptyRecycleBin(IntPtr hwnd, string root, uint flags);
  public static long[] Bin() {
    var info = new BININFO(); info.size = Marshal.SizeOf(typeof(BININFO));
    return SHQueryRecycleBin(null, ref info) == 0 ? new long[] { info.bytes, info.items } : new long[] { 0, 0 };
  }
  // No question and no window of its own: Velmor has asked before.
  public static bool EmptyBin() { return SHEmptyRecycleBin(IntPtr.Zero, null, 7) == 0; }
  public static void Close(long hwnd) { PostMessage(new IntPtr(hwnd), 0x0010, IntPtr.Zero, IntPtr.Zero); }
}
'@

$loaded = $false
function Import-Native {
  if (-not $script:loaded) { Add-Type -TypeDefinition $script:source; $script:loaded = $true }
}

# ---- Upkeep: programs that start with Windows. Only entries of this user can be changed, the way Task Manager does it. ----
$cv = 'Software\Microsoft\Windows\CurrentVersion'
function Get-StartupPlaces {
  $approved = "$cv\Explorer\StartupApproved"
  return @(
    @{ kind = 'run'; key = "HKCU:\$cv\Run"; state = "HKCU:\$approved\Run"; locked = $false },
    @{ kind = 'run'; key = "HKLM:\$cv\Run"; state = "HKLM:\$approved\Run"; locked = $true },
    @{ kind = 'run'; key = "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run"; state = "HKLM:\$approved\Run32"; locked = $true },
    @{ kind = 'folder'; key = [Environment]::GetFolderPath('Startup'); state = "HKCU:\$approved\StartupFolder"; locked = $false },
    @{ kind = 'folder'; key = [Environment]::GetFolderPath('CommonStartup'); state = "HKLM:\$approved\StartupFolder"; locked = $true }
  )
}
function Get-ExeName([string]$file, [string]$fallback) {
  try {
    $v = [Diagnostics.FileVersionInfo]::GetVersionInfo($file)
    # Some descriptions are whole sentences; Windows' own parts all carry the name of Windows.
    foreach ($n in $v.FileDescription, $v.ProductName) {
      $n = ([string]$n -replace '[\u00ae\u2122]', '').Trim()
      if ($n -and $n.Length -le 40 -and $n -notmatch 'Operating System') { return $n }
    }
  } catch { }
  return $fallback
}
function Get-StartupItems {
  foreach ($p in Get-StartupPlaces) {
    $state = Get-Item -LiteralPath $p.state -ErrorAction SilentlyContinue
    if ($p.kind -eq 'run') {
      $key = Get-Item -LiteralPath $p.key -ErrorAction SilentlyContinue
      $found = @(if ($key) { $key.GetValueNames() | Where-Object { $_ } | ForEach-Object { @{ id = $_; command = [Environment]::ExpandEnvironmentVariables([string]$key.GetValue($_)) } } })
    } else {
      $found = @(if ($p.key) { Get-ChildItem -LiteralPath $p.key -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne 'desktop.ini' } | ForEach-Object { @{ id = $_.Name; command = '' } } })
    }
    foreach ($f in $found) {
      $bytes = if ($state) { $state.GetValue($f.id) } else { $null }
      $name = [IO.Path]::GetFileNameWithoutExtension($f.id)
      if ($p.kind -eq 'run') {
        $name = $f.id
        $exe = if ($f.command -match '^\s*"([^"]+)"') { $Matches[1] } elseif ($f.command -match '^\s*(.+?\.exe)\b') { $Matches[1] } else { '' }
        # Names such as "MicrosoftEdgeAutoLaunch_5F2A..." or "com.squirrel.x.y" say little; the program knows its own name.
        if ($f.id -match '_[0-9A-Fa-f]{8,}|^com\.|^electron\.|\{') { $name = Get-ExeName $exe $f.id }
      }
      @{ id = ($p.kind + '|' + $f.id); name = $name; on = -not ($bytes -and ($bytes[0] -band 1)); locked = $p.locked; state = $p.state; value = $f.id }
    }
  }
}

# ---- Windows settings: only the five below can be changed. ----
$themeKey = "HKCU:\$cv\Themes\Personalize"
function Wait-Async($operation, [Type]$type) {
  $method = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
  $task = $method.MakeGenericMethod($type).Invoke($null, @($operation))
  if (-not $task.Wait(6000)) { throw 'windows did not answer' }
  return $task.Result
}
function Get-Radio([string]$kind) {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Devices.Radios.Radio, Windows.System.Devices, ContentType = WindowsRuntime]
  $all = Wait-Async ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
  return $all | Where-Object { [string]$_.Kind -eq $kind } | Select-Object -First 1
}
function Test-OnBattery {
  $b = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1
  return [bool]($b -and $b.BatteryStatus -eq 1)
}
# The texts of powercfg follow the language of Windows; the last two numbers are always the plugged-in and the battery value.
function Get-IdleMinutes([string]$group, [string]$name, [bool]$battery) {
  $n = [regex]::Matches((& powercfg.exe /q SCHEME_CURRENT $group $name | Out-String), '0x([0-9a-fA-F]{8})')
  if ($n.Count -lt 2) { return $null }
  return [int][Math]::Round([Convert]::ToInt64($n[$n.Count - $(if ($battery) { 1 } else { 2 })].Groups[1].Value, 16) / 60)
}

function Invoke-Request($r) {
  switch ($r.cmd) {
    'apps' { return @(Get-StartApps | ForEach-Object { @{ name = $_.Name; id = $_.AppID } }) }
    'launch' { Start-Process -FilePath ('shell:AppsFolder\' + $r.id); return $true }
    'windows' {
      Import-Native
      $cache = @{}
      return @([Native]::Windows() | ForEach-Object {
        $id = [int]$_.pid
        if (-not $cache.ContainsKey($id)) {
          $p = Get-Process -Id $id -ErrorAction SilentlyContinue
          $description = ''
          try { $description = [string]$p.Description } catch { }
          $cache[$id] = @{ process = [string]$p.ProcessName; description = $description }
        }
        @{ hwnd = $_.hwnd; pid = $id; title = $_.title; process = $cache[$id].process; description = $cache[$id].description }
      })
    }
    'close' { Import-Native; foreach ($h in $r.hwnds) { [Native]::Close([long]$h) }; return $true }
    'move' { Import-Native; return [Native]::Move([long]$r.hwnd, [int]$r.x, [int]$r.y) }
    'placements' {
      Import-Native
      $cache = @{}
      return @([Native]::Placements() | ForEach-Object {
        $id = [int]$_.pid
        if (-not $cache.ContainsKey($id)) {
          $p = Get-Process -Id $id -ErrorAction SilentlyContinue
          $description = ''
          try { $description = [string]$p.Description } catch { }
          $cache[$id] = @{ process = [string]$p.ProcessName; description = $description }
        }
        @{ hwnd = $_.hwnd; pid = $id; title = $_.title; process = $cache[$id].process; description = $cache[$id].description; state = $_.state; mx = $_.mx; my = $_.my; x = $_.x; y = $_.y; w = $_.w; h = $_.h; place = @($_.place) }
      })
    }
    'place' { Import-Native; return [Native]::Place([long]$r.hwnd, [int]$r.x, [int]$r.y, [double[]]$r.spot) }
    'showas' { Import-Native; return [Native]::ShowAs([long]$r.hwnd, [int]$r.x, [int]$r.y, [string]$r.as) }
    'unplace' { Import-Native; return [Native]::Unplace([long]$r.hwnd, [int[]]$r.place) }
    'getsettings' {
      $battery = Test-OnBattery
      $radio = { param($kind) try { $x = Get-Radio $kind; if ($x) { [string]$x.State -eq 'On' } else { $null } } catch { $null } }
      return @{
        theme = $(if ((Get-ItemProperty -LiteralPath $themeKey -ErrorAction SilentlyContinue).AppsUseLightTheme -eq 0) { 'dark' } else { 'light' })
        bluetooth = & $radio 'Bluetooth'; wifi = & $radio 'WiFi'; battery = $battery
        screenOff = Get-IdleMinutes 'SUB_VIDEO' 'VIDEOIDLE' $battery; sleep = Get-IdleMinutes 'SUB_SLEEP' 'STANDBYIDLE' $battery
      }
    }
    'setsetting' {
      switch ($r.name) {
        'theme' {
          $light = [int]($r.value -eq 'light')
          foreach ($n in 'AppsUseLightTheme', 'SystemUsesLightTheme') { $null = New-ItemProperty -LiteralPath $themeKey -Name $n -Value $light -PropertyType DWord -Force }
          Import-Native; [Native]::ThemeChanged()
          return $true
        }
        { $_ -in 'bluetooth', 'wifi' } {
          $x = Get-Radio $(if ($r.name -eq 'wifi') { 'WiFi' } else { 'Bluetooth' })
          if (-not $x) { return $false }
          $status = [Windows.Devices.Radios.RadioAccessStatus]
          if ([string](Wait-Async ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) $status) -ne 'Allowed') { return $false }
          return [string](Wait-Async ($x.SetStateAsync($(if ($r.value) { 'On' } else { 'Off' }))) $status) -eq 'Allowed'
        }
        { $_ -in 'screenOff', 'sleep' } {
          $what = $(if ($r.name -eq 'sleep') { 'standby' } else { 'monitor' }) + '-timeout-' + $(if (Test-OnBattery) { 'dc' } else { 'ac' })
          & powercfg.exe /change $what ([int]$r.value) | Out-Null
          return $LASTEXITCODE -eq 0
        }
      }
      return $false
    }
    'browsers' {
      $progId = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice' -ErrorAction SilentlyContinue).ProgId
      $default = ''
      if ($progId) { $default = [string](Get-ItemProperty "Registry::HKEY_CLASSES_ROOT\$progId\shell\open\command" -ErrorAction SilentlyContinue).'(default)' }
      $seen = @{}
      return @(foreach ($root in 'HKLM:\SOFTWARE\Clients\StartMenuInternet', 'HKCU:\SOFTWARE\Clients\StartMenuInternet') {
        foreach ($key in Get-ChildItem $root -ErrorAction SilentlyContinue) {
          $exe = ([string](Get-ItemProperty (Join-Path $key.PSPath 'shell\open\command') -ErrorAction SilentlyContinue).'(default)').Trim('"')
          if ($seen[$exe] -or -not $exe -or -not (Test-Path -LiteralPath $exe)) { continue }
          $seen[$exe] = $true
          @{ name = [string]$key.GetValue(''); exe = $exe; isDefault = ($default.IndexOf($exe, [StringComparison]::OrdinalIgnoreCase) -ge 0) }
        }
      })
    }
    'front' { Import-Native; return [Native]::Front() }
    'games' {
      # The programs Windows itself treats as games (Game Bar).
      return @(Get-ChildItem 'HKCU:\System\GameConfigStore\Children' -ErrorAction SilentlyContinue | ForEach-Object { [string]$_.GetValue('MatchedExeFullPath') } | Where-Object { $_ })
    }
    'disks' {
      return @([IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq 'Fixed' -and $_.IsReady } | ForEach-Object {
        @{ name = $_.Name.TrimEnd('\'); used = $_.TotalSize - $_.TotalFreeSpace; total = $_.TotalSize }
      })
    }
    'programs' {
      $list = foreach ($k in "HKLM:\$cv\Uninstall", 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall', "HKCU:\$cv\Uninstall") {
        foreach ($i in Get-ChildItem -LiteralPath $k -ErrorAction SilentlyContinue) {
          if ($i.GetValue('SystemComponent') -eq 1 -or $i.GetValue('ParentKeyName')) { continue }
          $size = $i.GetValue('EstimatedSize'); $name = $i.GetValue('DisplayName')
          if ($name -and $size -is [int] -and $size -gt 0) { @{ name = [string]$name; size = [long]$size * 1024 } }
        }
      }
      $steam = [string](Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
      return @{ list = @($list); steam = $steam }
    }
    'memory' {
      $own = (Get-Process -Id $PID).SessionId
      $skip = 'explorer|svchost|Memory Compression|System|Idle|Registry|dwm|csrss|winlogon|lsass|fontdrvhost|conhost|sihost|ctfmon|RuntimeBroker|TextInputHost|SearchHost|StartMenuExperienceHost|ShellExperienceHost|ShellHost|dllhost|powershell'
      $top = Get-Process | Where-Object { $_.SessionId -eq $own -and $_.ProcessName -notmatch "^($skip)$" } | Group-Object ProcessName |
        ForEach-Object { [pscustomobject]@{ first = $_.Group[0]; name = $_.Name; size = ($_.Group | Measure-Object PrivateMemorySize64 -Sum).Sum } } | Sort-Object size -Descending | Select-Object -First 8
      return @($top | ForEach-Object { @{ name = (Get-ExeName $_.first.Path $_.name); size = [long]$_.size } })
    }
    'startup' {
      return @(Get-StartupItems | ForEach-Object { @{ id = $_.id; name = $_.name; on = $_.on; locked = $_.locked } })
    }
    'setstartup' {
      $item = Get-StartupItems | Where-Object { $_.id -ceq $r.id -and -not $_.locked } | Select-Object -First 1
      if (-not $item) { throw 'not a startup entry of this user' }
      if (-not (Test-Path -LiteralPath $item.state)) { $null = New-Item -Path $item.state -Force }
      [byte[]]$value = if ($r.on) { @(2) + @(0) * 11 } else { @(3, 0, 0, 0) + [BitConverter]::GetBytes([DateTime]::UtcNow.ToFileTimeUtc()) }
      $null = New-ItemProperty -LiteralPath $item.state -Name $item.value -Value $value -PropertyType Binary -Force
      return $true
    }
    'bin' { Import-Native; $b = [Native]::Bin(); return @{ size = $b[0]; count = $b[1] } }
    'emptybin' { Import-Native; return [Native]::EmptyBin() }
    'undelete' {
      # Only paths that Velmor itself has put into the bin (its own journal). Nothing is overwritten.
      $wanted = @($r.paths | Select-Object -First 500 | Where-Object { -not (Test-Path -LiteralPath $_) })
      $items = @((New-Object -ComObject Shell.Application).Namespace(10).Items() | ForEach-Object {
        @{ item = $_; from = (Join-Path ([string]$_.ExtendedProperty('System.Recycle.DeletedFrom')) ([string]$_.ExtendedProperty('System.FileName'))); at = $_.ExtendedProperty('System.Recycle.DateDeleted') }
      })
      foreach ($p in $wanted) {
        $hit = $items | Where-Object { $_.from -eq $p } | Sort-Object { $_.at } -Descending | Select-Object -First 1
        if ($hit) { $hit.item.InvokeVerb('undelete') }
      }
      $until = [DateTime]::Now.AddSeconds(8)
      while ([DateTime]::Now -lt $until -and @($wanted | Where-Object { -not (Test-Path -LiteralPath $_) }).Count) { Start-Sleep -Milliseconds 150 }
      return @($wanted | Where-Object { Test-Path -LiteralPath $_ })
    }
    'parts' {
      # Names only, for "will this game run on my computer".
      $gpus = @(Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Where-Object { $_.PNPDeviceID -like 'PCI*' } | ForEach-Object { [string]$_.Name })
      $memory = (Get-CimInstance Win32_PhysicalMemory -ErrorAction SilentlyContinue | Measure-Object -Property Capacity -Sum).Sum
      return @{ gpus = $gpus; memory = [double]$memory }
    }
    'temperature' {
      # Tenths of a kelvin. Many computers do not report it at all; then there is no value.
      $t = @(Get-CimInstance Win32_PerfFormattedData_Counters_ThermalZoneInformation -ErrorAction SilentlyContinue | ForEach-Object { $_.HighPrecisionTemperature / 10 - 273.15 } | Where-Object { $_ -gt 5 -and $_ -lt 120 })
      if (-not $t.Count) { return $null }
      return [int]($t | Measure-Object -Maximum).Maximum
    }
    'getvolume' { Import-Native; return @{ level = [Native]::Volume; mute = [Native]::Mute } }
    'setvolume' {
      Import-Native
      if ($null -ne $r.level) { [Native]::Volume = [float]$r.level }
      if ($null -ne $r.mute) { [Native]::Mute = [bool]$r.mute }
      return @{ level = [Native]::Volume; mute = [Native]::Mute }
    }
    'key' { Import-Native; [Native]::Key([byte]$r.vk); return $true }
    'lock' { Import-Native; return [Native]::LockWorkStation() }
    'sleep' {
      Add-Type -AssemblyName System.Windows.Forms
      return [System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)
    }
    'powerplan' {
      # Classic plans are missing on many laptops; fall back to the power mode slider.
      $ErrorActionPreference = 'Continue'
      $null = & powercfg.exe /setactive $r.plan 2>&1
      $code = $LASTEXITCODE
      $ErrorActionPreference = 'Stop'
      if ($code -eq 0 -and -not $r.balanced) { return 'plan' }
      Import-Native
      if ([Native]::PowerSetActiveOverlayScheme([Guid]$r.overlay) -ne 0) { throw 'power mode not supported' }
      return 'overlay'
    }
    'getpower' {
      Import-Native
      $plan = ''
      if ((& powercfg.exe /getactivescheme | Out-String) -match '[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}') { $plan = $Matches[0] }
      $overlay = [Guid]::Empty.ToString()
      try { $overlay = [Native]::Overlay } catch { }
      return @{ plan = $plan; overlay = $overlay }
    }
    'restorepower' {
      $ErrorActionPreference = 'Continue'
      $null = & powercfg.exe /setactive ([Guid]$r.plan).ToString() 2>&1
      $code = $LASTEXITCODE
      $ErrorActionPreference = 'Stop'
      Import-Native
      # The slider does not exist on every computer; the classic plan alone is enough there.
      try { $null = [Native]::PowerSetActiveOverlayScheme([Guid]$r.overlay) } catch { }
      if ($code -ne 0) { throw 'power plan not restored' }
      return $true
    }
    'battery' {
      $b = Get-CimInstance Win32_Battery | Select-Object -First 1
      if (-not $b) { return $null }
      return @{ percent = $b.EstimatedChargeRemaining; charging = ($b.BatteryStatus -ne 1) }
    }
    default { throw "unknown command" }
  }
}

function ConvertTo-Ascii([string]$s) {
  return [regex]::Replace($s, '[^\x20-\x7e]', { param($m) '\u{0:x4}' -f [int][char]$m.Value })
}

while ($null -ne ($line = [Console]::In.ReadLine())) {
  if (-not $line.Trim()) { continue }
  $id = $null
  try {
    $request = $line | ConvertFrom-Json
    $id = $request.id
    $result = Invoke-Request $request.body
    $reply = @{ id = $id; ok = $true; result = $result }
  } catch {
    $reply = @{ id = $id; ok = $false; error = $_.Exception.Message }
  }
  [Console]::Out.WriteLine((ConvertTo-Ascii ($reply | ConvertTo-Json -Depth 5 -Compress)))
}
