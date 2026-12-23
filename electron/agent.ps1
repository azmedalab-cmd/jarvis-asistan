# JARVIS Windows helper. Reads one JSON request per line from stdin, writes one JSON reply per line.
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
  public static void Close(long hwnd) { PostMessage(new IntPtr(hwnd), 0x0010, IntPtr.Zero, IntPtr.Zero); }
}
'@

$loaded = $false
function Import-Native {
  if (-not $script:loaded) { Add-Type -TypeDefinition $script:source; $script:loaded = $true }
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
