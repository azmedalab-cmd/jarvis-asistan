# Velmor device helper: screens, sound output, microphone, mouse light and pointer.
# Reads one JSON request per line from stdin, writes one JSON reply per line.
# Only the fixed commands below exist; request values are never executed as code.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$source = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32.SafeHandles;

// ---- Monitors (DDC/CI) ----

public static class Screens {
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct PHYSICAL { public IntPtr handle; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string name; }
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(POINT p, uint flags);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("dxva2.dll")] static extern bool GetNumberOfPhysicalMonitorsFromHMONITOR(IntPtr m, out uint n);
  [DllImport("dxva2.dll")] static extern bool GetPhysicalMonitorsFromHMONITOR(IntPtr m, uint n, [Out] PHYSICAL[] p);
  [DllImport("dxva2.dll")] static extern bool DestroyPhysicalMonitors(uint n, PHYSICAL[] p);
  [DllImport("dxva2.dll")] static extern bool GetVCPFeatureAndVCPFeatureReply(IntPtr h, byte code, IntPtr type, out uint current, out uint max);
  [DllImport("dxva2.dll")] static extern bool SetVCPFeature(IntPtr h, byte code, uint value);
  [DllImport("dxva2.dll")] static extern bool GetCapabilitiesStringLength(IntPtr h, out uint length);
  [DllImport("dxva2.dll", CharSet = CharSet.Ansi)] static extern bool CapabilitiesRequestAndCapabilitiesReply(IntPtr h, StringBuilder s, uint length);

  static T With<T>(int x, int y, Func<IntPtr, T> use) {
    IntPtr old = SetThreadDpiAwarenessContext(new IntPtr(-4));
    try {
      IntPtr m = MonitorFromPoint(new POINT { X = x, Y = y }, 2);
      uint n;
      if (!GetNumberOfPhysicalMonitorsFromHMONITOR(m, out n) || n == 0) throw new Exception("no monitor");
      var p = new PHYSICAL[n];
      if (!GetPhysicalMonitorsFromHMONITOR(m, n, p)) throw new Exception("no monitor");
      try { return use(p[0].handle); } finally { DestroyPhysicalMonitors(n, p); }
    } finally { SetThreadDpiAwarenessContext(old); }
  }

  // The monitor bus is slow and drops messages now and then: try three times.
  static bool Retry(Func<bool> f) {
    for (int i = 0; i < 3; i++) { if (f()) return true; Thread.Sleep(60); }
    return false;
  }

  public static int[] Read(int x, int y, byte code) {
    return With(x, y, h => {
      uint c = 0, m = 0;
      if (!Retry(() => GetVCPFeatureAndVCPFeatureReply(h, code, IntPtr.Zero, out c, out m))) throw new Exception("monitor does not answer");
      return new[] { (int)c, (int)m };
    });
  }
  public static bool Write(int x, int y, byte code, uint value) {
    return With(x, y, h => {
      if (!Retry(() => SetVCPFeature(h, code, value))) throw new Exception("monitor does not answer");
      return true;
    });
  }
  public static string Capabilities(int x, int y) {
    return With(x, y, h => {
      uint n = 0;
      if (!Retry(() => GetCapabilitiesStringLength(h, out n)) || n == 0) return "";
      var s = new StringBuilder((int)n + 1);
      return Retry(() => CapabilitiesRequestAndCapabilitiesReply(h, s, n)) ? s.ToString() : "";
    });
  }
  public static void Off() { PostMessage(new IntPtr(0xFFFF), 0x0112, new IntPtr(0xF170), new IntPtr(2)); }
}

// ---- Sound ----

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IVolume {
  int a(IntPtr p); int b(IntPtr p); int c(out int n);
  int d(float v, IntPtr ctx); int e(float v, IntPtr ctx); int f(out float v); int g(out float v);
  int h(uint ch, float v, IntPtr ctx); int i(uint ch, float v, IntPtr ctx); int j(uint ch, out float v); int k(uint ch, out float v);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, IntPtr ctx);
  int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}
[StructLayout(LayoutKind.Sequential)] public struct PropertyKey { public Guid id; public int pid; }
[StructLayout(LayoutKind.Explicit, Size = 24)] public struct PropVariant { [FieldOffset(0)] public short vt; [FieldOffset(8)] public IntPtr p; }
[Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPropertyStore { int GetCount(out int n); int GetAt(int i, out PropertyKey k); int GetValue(ref PropertyKey k, out PropVariant v); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDevice {
  int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o);
  int OpenPropertyStore(int access, out IPropertyStore s);
  int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
  int GetState(out int state);
}
[Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDeviceList { int GetCount(out int n); int Item(int i, out IDevice d); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDeviceEnumerator { int EnumAudioEndpoints(int flow, int state, out IDeviceList l); int GetDefaultAudioEndpoint(int flow, int role, out IDevice d); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DeviceEnumerator { }
[Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPolicyConfig {
  int a(); int b(); int c(); int d(); int e(); int f(); int g(); int h(); int i(); int j();
  int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
}
[ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")] class PolicyConfig { }

public static class Sound {
  [DllImport("ole32.dll")] static extern int PropVariantClear(ref PropVariant v);
  static IDeviceEnumerator All() { return (IDeviceEnumerator)new DeviceEnumerator(); }
  static string Name(IDevice d) {
    IPropertyStore s;
    Marshal.ThrowExceptionForHR(d.OpenPropertyStore(0, out s));
    var key = new PropertyKey { id = new Guid("A45C254E-DF1C-4EFD-8020-67D146A850E0"), pid = 14 };
    PropVariant v;
    Marshal.ThrowExceptionForHR(s.GetValue(ref key, out v));
    string name = v.vt == 31 ? Marshal.PtrToStringUni(v.p) : "";
    PropVariantClear(ref v);
    return name;
  }
  public class Output { public string id; public string name; public bool current; public bool connected; }
  public static List<Output> Outputs() {
    IDeviceList l; IDevice d; int n, state; string now = "";
    var e = All();
    if (e.GetDefaultAudioEndpoint(0, 1, out d) == 0) d.GetId(out now);
    // 1: ready, 8: known but not connected right now (a Bluetooth speaker that is switched off)
    Marshal.ThrowExceptionForHR(e.EnumAudioEndpoints(0, 9, out l));
    l.GetCount(out n);
    var list = new List<Output>();
    for (int i = 0; i < n; i++) {
      string id;
      l.Item(i, out d); d.GetId(out id); d.GetState(out state);
      list.Add(new Output { id = id, name = Name(d), current = id == now, connected = state == 1 });
    }
    return list;
  }
  public static void Use(string id) {
    var p = (IPolicyConfig)new PolicyConfig();
    for (int role = 0; role < 3; role++) Marshal.ThrowExceptionForHR(p.SetDefaultEndpoint(id, role));
  }
  static IVolume Mic(out string name) {
    IDevice d; object o; Guid id = typeof(IVolume).GUID;
    Marshal.ThrowExceptionForHR(All().GetDefaultAudioEndpoint(1, 0, out d));
    name = Name(d);
    Marshal.ThrowExceptionForHR(d.Activate(ref id, 23, IntPtr.Zero, out o));
    return (IVolume)o;
  }
  public static string MuteMic(bool mute) { string name; Marshal.ThrowExceptionForHR(Mic(out name).SetMute(mute, IntPtr.Zero)); return name; }
  public static bool MicMuted() { string name; bool m; Marshal.ThrowExceptionForHR(Mic(out name).GetMute(out m)); return m; }
}

// ---- Logitech mouse light (HID++ 2.0). Colours are written to volatile memory only; the mouse forgets them when unplugged. ----

public static class Light {
  [DllImport("hid.dll")] static extern void HidD_GetHidGuid(out Guid g);
  [DllImport("hid.dll")] static extern bool HidD_GetAttributes(SafeFileHandle h, ref ATTRIBUTES a);
  [DllImport("hid.dll")] static extern bool HidD_GetPreparsedData(SafeFileHandle h, out IntPtr d);
  [DllImport("hid.dll")] static extern bool HidD_FreePreparsedData(IntPtr d);
  [DllImport("hid.dll")] static extern int HidP_GetCaps(IntPtr d, out CAPS c);
  [DllImport("setupapi.dll", CharSet = CharSet.Unicode)] static extern IntPtr SetupDiGetClassDevs(ref Guid g, IntPtr e, IntPtr w, uint flags);
  [DllImport("setupapi.dll")] static extern bool SetupDiEnumDeviceInterfaces(IntPtr s, IntPtr d, ref Guid g, uint i, ref IFACE f);
  [DllImport("setupapi.dll", CharSet = CharSet.Unicode)] static extern bool SetupDiGetDeviceInterfaceDetail(IntPtr s, ref IFACE f, IntPtr detail, int size, out int need, IntPtr d);
  [DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr s);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern SafeFileHandle CreateFile(string n, uint access, uint share, IntPtr s, uint create, uint flags, IntPtr t);
  [StructLayout(LayoutKind.Sequential)] struct ATTRIBUTES { public int size; public ushort vendor, product, version; }
  [StructLayout(LayoutKind.Sequential)] struct IFACE { public int size; public Guid g; public int flags; public IntPtr r; }
  [StructLayout(LayoutKind.Sequential)] struct CAPS {
    public ushort usage, page, input, output, feature;
    [MarshalAs(UnmanagedType.ByValArray, SizeConst = 17)] public ushort[] reserved;
    [MarshalAs(UnmanagedType.ByValArray, SizeConst = 10)] public ushort[] rest;
  }
  const byte SW = 0x0A;

  static List<string> Paths() {
    Guid g; HidD_GetHidGuid(out g);
    var list = new List<string>();
    IntPtr set = SetupDiGetClassDevs(ref g, IntPtr.Zero, IntPtr.Zero, 0x12);
    try {
      var f = new IFACE(); f.size = Marshal.SizeOf(typeof(IFACE));
      for (uint i = 0; SetupDiEnumDeviceInterfaces(set, IntPtr.Zero, ref g, i, ref f); i++) {
        int need;
        SetupDiGetDeviceInterfaceDetail(set, ref f, IntPtr.Zero, 0, out need, IntPtr.Zero);
        IntPtr b = Marshal.AllocHGlobal(need);
        try {
          Marshal.WriteInt32(b, IntPtr.Size == 8 ? 8 : 6);
          int again;
          if (SetupDiGetDeviceInterfaceDetail(set, ref f, b, need, out again, IntPtr.Zero)) list.Add(Marshal.PtrToStringUni(new IntPtr(b.ToInt64() + 4)));
        } finally { Marshal.FreeHGlobal(b); }
      }
    } finally { SetupDiDestroyDeviceInfoList(set); }
    return list;
  }

  static FileStream Open() {
    foreach (string path in Paths()) {
      if (path.IndexOf("vid_046d", StringComparison.OrdinalIgnoreCase) < 0) continue;
      SafeFileHandle h = CreateFile(path, 0xC0000000, 3, IntPtr.Zero, 3, 0x40000000, IntPtr.Zero);
      if (h.IsInvalid) continue;
      IntPtr d; CAPS c = new CAPS();
      if (HidD_GetPreparsedData(h, out d)) { HidP_GetCaps(d, out c); HidD_FreePreparsedData(d); }
      if (c.page == 0xFF00 && c.output == 20) return new FileStream(h, FileAccess.ReadWrite, 20, true);
      h.Close();
    }
    return null;
  }

  static byte[] Ask(FileStream s, byte feature, byte function, params byte[] data) {
    var m = new byte[20];
    m[0] = 0x11; m[1] = 0xFF; m[2] = feature; m[3] = (byte)(function << 4 | SW);
    Array.Copy(data, 0, m, 4, data.Length);
    s.Write(m, 0, 20); s.Flush();
    var end = DateTime.UtcNow.AddMilliseconds(800);
    while (DateTime.UtcNow < end) {
      var r = new byte[20];
      var t = s.ReadAsync(r, 0, 20);
      if (!t.Wait(400)) break;
      if (r[2] == 0xFF && r[3] == feature) throw new Exception("mouse refused the request");
      if (r[2] == feature && r[3] == m[3]) return r;
    }
    throw new Exception("mouse does not answer");
  }

  public static int Zones() {
    using (FileStream s = Open()) {
      if (s == null) return 0;
      byte feature = Ask(s, 0, 0, 0x80, 0x70)[4];
      return feature == 0 ? 0 : Ask(s, feature, 0)[4];
    }
  }

  // What every zone shows now: zone, effect and its 10 settings (function 14 only reads).
  static string Look(FileStream s, byte feature) {
    string all = "";
    int zones = Ask(s, feature, 0)[4];
    for (byte z = 0; z < zones; z++) all += (z > 0 ? "-" : "") + BitConverter.ToString(Ask(s, feature, 14, z), 4, 12);
    return all;
  }
  static string before, wanted;
  static int[] color;

  // The mouse can fall back to its old colour by itself. Writes ours again then, but leaves any new colour the person picked elsewhere.
  // Returns false when there is nothing left to hold.
  public static bool Hold() {
    if (color == null) return false;
    string now;
    using (FileStream s = Open()) {
      if (s == null) return true;
      now = Look(s, Ask(s, 0, 0, 0x80, 0x70)[4]);
    }
    if (now == wanted) return true;
    // It already had this colour when we began (Velmor was restarted), so the first other colour is the old one.
    if (before == wanted) before = now;
    if (now != before) { color = null; return false; }
    Set(color[0], color[1], color[2]);
    return true;
  }

  // Puts back what the mouse showed before the first change. Without that (Velmor was restarted meanwhile), function 8 makes
  // the mouse show its own stored colour. Returns false when there is no such mouse.
  public static bool Release() {
    using (FileStream s = Open()) {
      if (s == null) return false;
      byte feature = Ask(s, 0, 0, 0x80, 0x70)[4];
      if (feature == 0) return false;
      if (color == null) { Ask(s, feature, 8, 0); return true; }
      string[] old = before.Split('-');
      for (int at = 0; at < old.Length; at += 12) {
        var data = new byte[13];
        for (int i = 0; i < 12; i++) data[i] = Convert.ToByte(old[at + i], 16);
        Ask(s, feature, 3, data);
      }
      color = null;
      return true;
    }
  }

  // Returns the number of lit zones, 0 when there is no such mouse. "off" and "fixed" effects have ids 0 and 1.
  public static int Set(int r, int g, int b) {
    using (FileStream s = Open()) {
      if (s == null) return 0;
      byte feature = Ask(s, 0, 0, 0x80, 0x70)[4];
      if (feature == 0) return 0;
      int zones = Ask(s, feature, 0)[4], done = 0;
      try { if (color == null) before = Look(s, feature); } catch (Exception) { before = null; }
      bool off = r + g + b == 0;
      for (byte z = 0; z < zones; z++) {
        int effects = Ask(s, feature, 1, z)[7];
        for (byte e = 0; e < effects; e++) {
          byte[] info = Ask(s, feature, 2, z, e);
          if ((info[6] << 8 | info[7]) != (off ? 0 : 1)) continue;
          Ask(s, feature, 3, z, e, (byte)r, (byte)g, (byte)b, 0, 0, 0, 0, 0, 0, 0, 0);
          done++;
          break;
        }
      }
      // Older mice cannot tell their colour; there is nothing to hold then.
      try { wanted = Look(s, feature); color = done > 0 && before != null ? new int[] { r, g, b } : null; } catch (Exception) { color = null; }
      return done;
    }
  }
}

// ---- Pointer: the hand in front of the camera moves the mouse ----

// ---- Hand pointer ----
// While the hand drives the mouse, the arrow turns into a small golden ring. The system cursor itself is swapped, in memory
// only (the registry is never touched): no lag, never two cursors, visible above the Start menu too.
// The arrow comes back when the hand rests, the real mouse moves or this process ends. If this process is killed or hangs,
// cursor.ps1, a guard outside our process tree, brings it back. Without a living guard the arrow is never replaced.

public static class Ring {
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct ICON { public int icon, x, y; public IntPtr mask, color; }
  [StructLayout(LayoutKind.Sequential)] struct BITMAP { public int type, width, height, stride; public short planes, bits; public IntPtr data; }
  [DllImport("user32.dll")] static extern bool SetSystemCursor(IntPtr c, uint id);
  [DllImport("user32.dll")] static extern IntPtr LoadCursor(IntPtr module, IntPtr id);
  [DllImport("user32.dll")] static extern IntPtr CopyIcon(IntPtr c);
  [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr c);
  [DllImport("user32.dll")] static extern bool GetIconInfo(IntPtr c, out ICON i);
  [DllImport("user32.dll")] static extern IntPtr CreateIconIndirect(ref ICON i);
  [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint action, uint n, IntPtr p, uint flags);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(POINT p, uint flags);
  [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr m, int kind, out uint x, out uint y);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);
  [DllImport("gdi32.dll")] static extern int GetObject(IntPtr o, int size, out BITMAP b);

  const uint NORMAL = 32512, TEXT = 32513, LINK = 32649, WAIT = 32514, BUSY = 32650, NO = 32648;
  // Resizing and moving: down-right, up-right, sideways, up-down, everywhere.
  const uint FALL = 32642, RISE = 32643, WIDE = 32644, TALL = 32645, ALL = 32646;
  // Without a word from the hand for this long the arrow returns.
  const int KEEP_MS = 500;
  const int FLASH_MS = 140;
  const int STEPS = 4;
  // Same list as in cursor.ps1. A program's own cursors (a drawing tool, some browser dividers) cannot be replaced.
  static readonly uint[] kinds = { NORMAL, TEXT, LINK, WAIT, BUSY, NO, FALL, RISE, WIDE, TALL, ALL };
  static readonly object gate = new object();
  static readonly Dictionary<string, IntPtr> drawn = new Dictionary<string, IntPtr>();
  static readonly Dictionary<uint, string> given = new Dictionary<uint, string>();
  static readonly Dictionary<uint, IntPtr> kept = new Dictionary<uint, IntPtr>();
  static Timer timer;
  static EventWaitHandle active, beat;
  static string script, guard, shown;
  static bool on, down;
  static int heard, flash, begun, beaten, checkedAt, step;
  // Width of the person's arrow as Windows loads it, and its size at 100% scale.
  static int ruler, plain;

  // ---- Guard ----

  static bool Guarded() {
    Mutex alive;
    if (guard != null && Mutex.TryOpenExisting(guard + "-alive", out alive)) { alive.Dispose(); return true; }
    int now = Environment.TickCount;
    if (guard != null && now - begun < 8000) return false;
    begun = now;
    if (!File.Exists(script) || script.IndexOfAny(new[] { '%', '"' }) >= 0) return false;
    int pid = System.Diagnostics.Process.GetCurrentProcess().Id;
    if (guard == null) {
      guard = "Local\\Velmor-imlec-" + pid + "-" + Guid.NewGuid().ToString("N");
      active = new EventWaitHandle(false, EventResetMode.ManualReset, guard + "-on");
      beat = new EventWaitHandle(false, EventResetMode.AutoReset, guard + "-beat");
    }
    // cmd ends at once, so the guard has no parent and survives when the whole tree is killed. It must not keep our folder busy.
    string system = Environment.SystemDirectory;
    var start = new System.Diagnostics.ProcessStartInfo(Path.Combine(system, "cmd.exe"),
      "/d /c start \"\" /b \"" + Path.Combine(system, "WindowsPowerShell\\v1.0\\powershell.exe") + "\" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File \"" + script + "\" " + pid + " " + guard);
    start.UseShellExecute = false; start.CreateNoWindow = true; start.WorkingDirectory = system;
    System.Diagnostics.Process.Start(start).Dispose();
    return false;
  }

  // ---- Pictures ----

  static IntPtr Draw(uint kind, string look, int size) {
    int hot = (size - 1) / 2;
    using (var b = new System.Drawing.Bitmap(size, size, System.Drawing.Imaging.PixelFormat.Format32bppArgb)) {
      using (var g = System.Drawing.Graphics.FromImage(b)) {
        g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
        g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
        // The middle of the clicked pixel is the middle of the ring.
        float s = size / 32f, c = hot + 0.5f;
        var dark = System.Drawing.Color.FromArgb(235, 22, 12, 44);
        var gold = System.Drawing.Color.FromArgb(255, 255, 206, 110);
        var pale = System.Drawing.Color.FromArgb(255, 255, 246, 220);
        Action<float, System.Drawing.Color> disc = (r, color) => { using (var brush = new System.Drawing.SolidBrush(color)) g.FillEllipse(brush, c - r * s, c - r * s, 2 * r * s, 2 * r * s); };
        Action<float, float, System.Drawing.Color> ring = (r, w, color) => { using (var pen = new System.Drawing.Pen(color, w * s)) g.DrawEllipse(pen, c - r * s, c - r * s, 2 * r * s, 2 * r * s); };
        // Arrowheads outside the ring show which way the edge can be pulled; they stay while pulling.
        int[] ways = kind == WIDE ? new[] { 0, 180 } : kind == TALL ? new[] { 90, 270 } : kind == FALL ? new[] { 45, 225 } : kind == RISE ? new[] { 135, 315 } : kind == ALL ? new[] { 0, 90, 180, 270 } : new int[0];
        foreach (int way in ways) {
          var before = g.Save();
          g.TranslateTransform(c, c); g.RotateTransform(way); g.ScaleTransform(s, s);
          var head = new[] { new System.Drawing.PointF(14.2f, 0), new System.Drawing.PointF(9.8f, -3.6f), new System.Drawing.PointF(9.8f, 3.6f) };
          using (var pen = new System.Drawing.Pen(dark, 2.4f)) { pen.LineJoin = System.Drawing.Drawing2D.LineJoin.Round; g.DrawPolygon(pen, head); }
          using (var brush = new System.Drawing.SolidBrush(gold)) g.FillPolygon(brush, head);
          g.Restore(before);
        }
        if (look == "down") { disc(6.4f, dark); disc(5.2f, gold); }
        else if (look == "flash") { disc(9.2f, dark); disc(8f, gold); disc(4.6f, pale); }
        else {
          float r = (ways.Length > 0 ? 6f : 7.6f) - (ways.Length > 0 ? 1.4f : 2.8f) * (look[0] - '0') / STEPS;
          ring(r, 4f, dark);
          if (kind == WAIT || kind == BUSY) {
            // The program is busy: the ring is open.
            using (var pen = new System.Drawing.Pen(gold, 2f * s)) g.DrawArc(pen, c - r * s, c - r * s, 2 * r * s, 2 * r * s, -60, 250);
          }
          else ring(r, 2f, gold);
          if (kind == NO) { float d = r * 0.7071f * s; using (var pen = new System.Drawing.Pen(gold, 2f * s)) g.DrawLine(pen, c - d, c - d, c + d, c + d); }
        }
        if (look != "down" && look != "flash") {
          if (kind == TEXT) {
            using (var pen = new System.Drawing.Pen(dark, 4f * s)) g.DrawLine(pen, c, c - 4.2f * s, c, c + 4.2f * s);
            using (var pen = new System.Drawing.Pen(pale, 2f * s)) g.DrawLine(pen, c, c - 3.4f * s, c, c + 3.4f * s);
          }
          else if (kind == LINK) { disc(3.4f, dark); disc(2.5f, pale); }
          else if (kind != NO) { disc(2f, dark); disc(1.2f, pale); }
        }
      }
      IntPtr plain = b.GetHicon();
      ICON i;
      GetIconInfo(plain, out i);
      i.icon = 0; i.x = i.y = hot;
      IntPtr made = CreateIconIndirect(ref i);
      DeleteObject(i.mask); DeleteObject(i.color); DestroyIcon(plain);
      return made;
    }
  }

  static int WidthOf(IntPtr c) {
    ICON i; BITMAP b;
    if (!GetIconInfo(c, out i)) return 0;
    int got = GetObject(i.color != IntPtr.Zero ? i.color : i.mask, Marshal.SizeOf(typeof(BITMAP)), out b);
    DeleteObject(i.mask); if (i.color != IntPtr.Zero) DeleteObject(i.color);
    return got == 0 ? 0 : b.width;
  }

  // Is a ring still there from a run that was killed? It clicks in the exact middle of a square, coloured picture.
  // Only the first three are asked: the resize and move arrows of Windows itself click in the middle too.
  public static bool Left() {
    foreach (uint kind in new[] { NORMAL, TEXT, LINK }) {
      ICON i; BITMAP b;
      if (!GetIconInfo(LoadCursor(IntPtr.Zero, new IntPtr(kind)), out i)) continue;
      bool ours = i.color != IntPtr.Zero && GetObject(i.color, Marshal.SizeOf(typeof(BITMAP)), out b) != 0 && b.width == b.height && i.x == (b.width - 1) / 2 && i.y == i.x;
      DeleteObject(i.mask); if (i.color != IntPtr.Zero) DeleteObject(i.color);
      if (ours) return true;
    }
    return false;
  }

  // As large as the person's own arrow. Old arrows keep their size on every screen, new ones grow with the screen's scale.
  static int SizeAt(int x, int y) {
    double scale = 1;
    uint dx, dy;
    if (ruler > plain && GetDpiForMonitor(MonitorFromPoint(new POINT { X = x, Y = y }, 2), 0, out dx, out dy) == 0) scale = (double)plain / ruler * dx / 96;
    return Math.Max(24, Math.Min(256, (int)Math.Round(ruler * scale)));
  }

  static void Paint(int x, int y) {
    if (!on) {
      foreach (uint kind in kinds) {
        if (kept.ContainsKey(kind)) DestroyIcon(kept[kind]);
        kept[kind] = CopyIcon(LoadCursor(IntPtr.Zero, new IntPtr(kind)));
      }
      ruler = Math.Max(24, WidthOf(kept[NORMAL]));
      plain = Math.Max(32, Convert.ToInt32(Microsoft.Win32.Registry.GetValue("HKEY_CURRENT_USER\\Control Panel\\Cursors", "CursorBaseSize", 32) ?? 32));
    }
    string look = down ? "down" : flash != 0 && Environment.TickCount - flash < FLASH_MS ? "flash" : step.ToString();
    int size = SizeAt(x, y);
    string key = look + "/" + size;
    if (on && key == shown) return;
    if (!on) { active.Set(); on = true; given.Clear(); }
    foreach (uint kind in kinds) {
      // Only the three everyday cursors narrow with the fingers; swapping all of them at every step would hold the pointer up.
      string name = kind + "/" + (down || kind == NORMAL || kind == TEXT || kind == LINK ? look : "0") + "/" + size, last;
      if (given.TryGetValue(kind, out last) && last == name) continue;
      given[kind] = name;
      if (!drawn.ContainsKey(name)) drawn[name] = Draw(kind, look, size);
      // The system takes the cursor it is given: always hand over a copy.
      SetSystemCursor(CopyIcon(drawn[name]), kind);
    }
    shown = key;
  }

  // ---- Showing and hiding ----

  // near: 0 fingers apart, 1 touching.
  public static void Show(double near, bool pressed, string guardScript) {
    lock (gate) {
      script = guardScript;
      if (!Guarded()) return;
      heard = Environment.TickCount;
      if (down && !pressed) flash = heard | 1;
      down = pressed;
      double at = Math.Max(0, Math.Min(1, near)) * STEPS;
      if (Math.Abs(at - step) > 0.65) step = (int)Math.Round(at);
      int x, y;
      if (!Pointer.Here(out x, out y)) { Hide(); return; }
      Paint(x, y);
      if (timer == null) timer = new Timer(_ => Tick(), null, 30, 30); else timer.Change(30, 30);
    }
  }

  public static void Hide() {
    lock (gate) {
      if (!on) return;
      on = down = false; flash = 0; shown = null;
      if (timer != null) timer.Change(Timeout.Infinite, Timeout.Infinite);
      Arrow();
      active.Reset();
    }
  }

  // Loads the person's own cursors again. Some set-ups lose an enlarged arrow this way; then the kept copy is used.
  public static void Arrow() {
    lock (gate) {
      bool back = SystemParametersInfo(0x57, 0, IntPtr.Zero, 0);
      foreach (var k in kept)
        if (!back || WidthOf(LoadCursor(IntPtr.Zero, new IntPtr(k.Key))) != WidthOf(k.Value)) SetSystemCursor(CopyIcon(k.Value), k.Key);
    }
  }

  static void Tick() {
    if (!Monitor.TryEnter(gate)) return;
    try {
      if (!on) return;
      int now = Environment.TickCount, x, y;
      if (now - beaten > 400) { beaten = now; beat.Set(); }
      bool alone = false;
      if (now - checkedAt > 250) { checkedAt = now; alone = !Guarded(); }
      if (alone || now - heard > KEEP_MS || !Pointer.Here(out x, out y)) { Hide(); return; }
      Paint(x, y);
    } finally { Monitor.Exit(gate); }
  }
}

public static class Pointer {
  [StructLayout(LayoutKind.Sequential)] struct MOUSE { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public MOUSE m; }
  [StructLayout(LayoutKind.Sequential)] struct LAST { public uint size, time; }
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] i, int size);
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LAST l);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("kernel32.dll")] static extern uint GetTickCount();

  static uint ours, real;
  static bool begun, placed;
  static volatile bool held;
  static POINT put;
  static readonly object placing = new object();

  public static bool Held { get { return held; } }
  // Where the hand put the pointer; false once the real mouse has moved it away.
  public static bool Here(out int x, out int y) {
    lock (placing) {
      SetThreadDpiAwarenessContext(new IntPtr(-4));
      POINT p;
      bool ok = GetCursorPos(out p) && (!placed || (Math.Abs(p.X - put.X) <= 3 && Math.Abs(p.Y - put.Y) <= 3));
      x = p.X; y = p.Y;
      return ok;
    }
  }

  static void Send(uint flags, uint data) {
    var i = new INPUT[1];
    i[0].m.flags = flags; i[0].m.data = data;
    SendInput(1, i, Marshal.SizeOf(typeof(INPUT)));
  }

  // Milliseconds since the person really used the mouse or keyboard. Our own events are recognised by time and cursor position.
  public static int Quiet() {
    SetThreadDpiAwarenessContext(new IntPtr(-4));
    uint now = GetTickCount();
    var l = new LAST(); l.size = 8;
    GetLastInputInfo(ref l);
    if (!begun) { begun = true; ours = now - 600000; real = l.time; }
    POINT p; GetCursorPos(out p);
    bool moved = placed && (Math.Abs(p.X - put.X) > 3 || Math.Abs(p.Y - put.Y) > 3);
    if (moved || (int)(l.time - ours) > 25) { real = moved ? now : l.time; placed = false; }
    return (int)Math.Min(600000u, now - real);
  }
  static void Mark() { ours = GetTickCount(); }

  public static void Move(int x, int y) {
    SetThreadDpiAwarenessContext(new IntPtr(-4));
    // SetCursorPos alone does not wake hover effects in every program; the empty move does.
    lock (placing) {
      SetCursorPos(x, y); Send(0x0001, 0);
      GetCursorPos(out put); placed = true;
    }
    Mark();
  }
  public static void Button(bool down) {
    if (down == held) return;
    held = down;
    Send(down ? 0x0002u : 0x0004u, 0);
    Mark();
  }
  public static void Wake() { Send1(1); Send1(-1); Mark(); }
  static void Send1(int dx) { var i = new INPUT[1]; i[0].m.dx = dx; i[0].m.flags = 0x0001; SendInput(1, i, Marshal.SizeOf(typeof(INPUT))); }
  public static void Wheel(int amount) { Send(0x0800, unchecked((uint)amount)); Mark(); }
  public static void Right() { Send(0x0008, 0); Send(0x0010, 0); Mark(); }
  // Arrows, Print Screen, the Windows key and media keys are "extended"; an extended Alt would be AltGr.
  static uint Kind(byte vk) { return (vk >= 0x21 && vk <= 0x2e) || vk == 0x5b || vk >= 0xa6 ? 1u : 0u; }
  public static void Keys(byte[] vks) {
    foreach (byte vk in vks) keybd_event(vk, 0, Kind(vk), UIntPtr.Zero);
    for (int i = vks.Length - 1; i >= 0; i--) keybd_event(vks[i], 0, Kind(vks[i]) | 2, UIntPtr.Zero);
    Mark();
  }
  public static void Zoom(int steps) {
    keybd_event(0x11, 0, 0, UIntPtr.Zero); Send(0x0800, unchecked((uint)(120 * steps))); keybd_event(0x11, 0, 2, UIntPtr.Zero);
    Mark();
  }
}
'@

$caps = @{}
$loaded = $false
$guard = Join-Path $PSScriptRoot 'cursor.ps1'
function Import-Native {
  if (-not $script:loaded) { Add-Type -TypeDefinition $script:source -ReferencedAssemblies System.Drawing; $script:loaded = $true }
}

function Get-Level($screen) {
  if ($screen.internal) { return [int](Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness | Select-Object -First 1).CurrentBrightness }
  $v = [Screens]::Read([int]$screen.x, [int]$screen.y, 0x10)
  return [int][Math]::Round(100 * $v[0] / [Math]::Max(1, $v[1]))
}

function Set-Level($screen, [int]$level) {
  if ($screen.internal) {
    $null = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods | Select-Object -First 1 |
      Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]0; Brightness = [byte]$level }
    return
  }
  $max = [Screens]::Read([int]$screen.x, [int]$screen.y, 0x10)[1]
  $null = [Screens]::Write([int]$screen.x, [int]$screen.y, 0x10, [uint32][Math]::Round($level * $max / 100))
}

# What is really playing, from Windows itself. The media key only toggles: it would start music that is not playing.
function Wait-Media($operation, [Type]$type) {
  $task = $script:asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  if (-not $task.Wait(3000)) { throw 'windows did not answer' }
  return $task.Result
}
function Get-MediaSessions {
  $manager = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  if (-not $script:asTask) {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $script:asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
  }
  if (-not $script:media) { $script:media = Wait-Media ($manager::RequestAsync()) $manager }
  return @($script:media.GetSessions())
}
function Test-Media($session, [string]$state) { return [string]$session.GetPlaybackInfo().PlaybackStatus -eq $state }
# "pause" stops everything that plays and returns whose it was; "resume" starts only what is in $apps and is still paused.
function Set-Media([bool]$pause, [string[]]$apps) {
  $done = @()
  foreach ($s in Get-MediaSessions) {
    $id = [string]$s.SourceAppUserModelId
    if ($pause) {
      if (-not (Test-Media $s 'Playing')) { continue }
      # A few programs only know the toggle; here it is certain that they play.
      if ((Wait-Media ($s.TryPauseAsync()) ([bool])) -or (Wait-Media ($s.TryTogglePlayPauseAsync()) ([bool]))) { $done += $id }
    } elseif ($apps -contains $id) {
      # A fist that opens at once comes before the program says that it has paused.
      for ($i = 0; $i -lt 10 -and -not (Test-Media $s 'Paused'); $i++) { Start-Sleep -Milliseconds 40 }
      if (-not (Test-Media $s 'Paused')) { continue }
      if ((Wait-Media ($s.TryPlayAsync()) ([bool])) -or (Wait-Media ($s.TryTogglePlayPauseAsync()) ([bool]))) { $done += $id }
    }
  }
  return $done
}

function Invoke-Request($r) {
  Import-Native
  switch ($r.cmd) {
    'brightness' {
      return @(foreach ($s in $r.screens) {
        try {
          $level = Get-Level $s
          if ($null -ne $r.set) { $level = [int]$r.set }
          if ($null -ne $r.change) { $level = $level + [int]$r.change }
          $level = [Math]::Max(0, [Math]::Min(100, $level))
          if ($null -ne $r.set -or $null -ne $r.change) { Set-Level $s $level }
          @{ id = $s.id; level = $level }
        } catch { @{ id = $s.id; error = $_.Exception.Message } }
      })
    }
    'wake' { [Pointer]::Wake(); return $true }
    'screensoff' { [Screens]::Off(); return $true }
    'input' {
      # Reading what a monitor supports takes seconds; it only changes with the monitor.
      $key = '{0},{1}' -f $r.x, $r.y
      if (-not $script:caps[$key]) { $script:caps[$key] = [Screens]::Capabilities([int]$r.x, [int]$r.y) }
      $caps = $script:caps[$key]
      $codes = @()
      if ($caps -match '\b60\s*\(([0-9A-Fa-f ]+)\)') { $codes = @($Matches[1].Trim() -split '\s+' | ForEach-Object { [Convert]::ToInt32($_, 16) }) }
      if ($null -ne $r.code) {
        if ($codes -notcontains [int]$r.code) { return @{ done = $false; codes = $codes } }
        $null = [Screens]::Write([int]$r.x, [int]$r.y, 0x60, [uint32]$r.code)
      }
      return @{ done = ($null -ne $r.code); codes = $codes }
    }
    'outputs' { return @([Sound]::Outputs() | ForEach-Object { @{ id = $_.id; name = $_.name; current = $_.current; connected = $_.connected } }) }
    'setoutput' { [Sound]::Use([string]$r.id); return $true }
    'mic' {
      if ($null -eq $r.mute) { return @{ mute = [Sound]::MicMuted(); name = '' } }
      $name = [Sound]::MuteMic([bool]$r.mute)
      return @{ mute = [Sound]::MicMuted(); name = $name }
    }
    'lights' { return [Light]::Zones() }
    'light' { return [Light]::Set([int]$r.r, [int]$r.g, [int]$r.b) }
    'holdlight' { return [Light]::Hold() }
    'freelight' { return [Light]::Release() }
    'obs' {
      $dir = foreach ($k in 'HKLM:\SOFTWARE\OBS Studio', 'HKLM:\SOFTWARE\WOW6432Node\OBS Studio') { if (Test-Path $k) { (Get-Item $k).GetValue('') } }
      $exe = @($dir) + "$env:ProgramFiles\obs-studio" | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'bin\64bit\obs64.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
      return @{ exe = [string]$exe; running = [bool](Get-Process -Name obs64 -ErrorAction SilentlyContinue) }
    }
    'pointer' {
      # The person's own hand always wins: while the real mouse or keyboard is in use, only releasing is allowed.
      $quiet = [Pointer]::Quiet()
      if ($quiet -ge [int]$r.rest) {
        if ($null -ne $r.x) { [Pointer]::Move([int]$r.x, [int]$r.y) }
        if ($r.button -eq 'down') { [Pointer]::Button($true) }
        if ($r.wheel) { [Pointer]::Wheel([int]$r.wheel) }
        if ($r.button -eq 'right') { [Pointer]::Right() }
        if ($r.zoom) { [Pointer]::Zoom([int]$r.zoom) }
        if ($r.vk) { [Pointer]::Keys([byte[]]@($r.vk)) }
      }
      if ($r.button -eq 'up' -or $quiet -lt [int]$r.rest) { [Pointer]::Button($false) }
      if ($null -ne $r.near -and $quiet -ge [int]$r.rest) { [Ring]::Show([double]$r.near, [Pointer]::Held, $script:guard) } else { [Ring]::Hide() }
      return $quiet
    }
    'media' {
      # The first question takes Windows half a second; "ready" asks it before the fist closes.
      if ($r.do -eq 'ready') { return @{ apps = @(Get-MediaSessions | Where-Object { Test-Media $_ 'Playing' } | ForEach-Object { [string]$_.SourceAppUserModelId }) } }
      return @{ apps = @(Set-Media ($r.do -eq 'pause') @($r.apps)) }
    }
    'arrow' { if (-not $r.left -or [Ring]::Left()) { [Ring]::Arrow() }; return $true }
    default { throw 'unknown command' }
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
# Velmor closed while the hand was dragging something: never leave the button pressed.
if ($loaded) { [Pointer]::Button($false); [Ring]::Hide() }
