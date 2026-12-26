# Velmor Pilot helper: reads the buttons, fields and text of the window in front and uses them.
# One JSON request per line on stdin, one JSON reply per line on stdout. Only the fixed commands below exist;
# request values are never executed as code. It runs only while Pilot or screen reading needs it, and nothing it
# reads is stored: the picture for text recognition stays in memory and never leaves this process.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$source = @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;

public static class Pilot {
  static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 16000000 };

  // ---- Win32 ----
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct MOUSE { public int dx, dy; public int data; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct KEY { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct BOTH { [FieldOffset(0)] public MOUSE m; [FieldOffset(0)] public KEY k; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public BOTH u; }
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint what);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint what);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int index);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] i, int size);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr h);
  [DllImport("user32.dll")] static extern int GetAwarenessFromDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
  [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr m, int type, out uint x, out uint y);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int v, int size);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr p, uint flags, StringBuilder s, ref int n);

  // ---- Requests ----

  // Short codes; the caller turns them into sentences.
  class Trouble : Exception { public Trouble(string code) : base(code) { } }

  public static string Run(string line) {
    object id = null;
    try {
      var request = (Dictionary<string, object>)Json.DeserializeObject(line);
      id = request["id"];
      var body = (Dictionary<string, object>)request["body"];
      object result = null;
      Exception failed = null;
      // UI Automation wants its own thread, and a program that hangs must not hang this helper.
      var t = new Thread(() => {
        try { SetThreadDpiAwarenessContext(new IntPtr(-4)); result = Do(body); } catch (Exception e) { failed = e; }
      });
      t.IsBackground = true;
      t.SetApartmentState(ApartmentState.MTA);
      t.Start();
      if (!t.Join(12000)) throw new Trouble("slow");
      if (failed is ElementNotAvailableException) throw new Trouble("gone");
      if (failed != null) throw failed;
      return Ascii(Json.Serialize(new Dictionary<string, object> { { "id", id }, { "ok", true }, { "result", result } }));
    } catch (Exception e) {
      return Ascii(Json.Serialize(new Dictionary<string, object> { { "id", id }, { "ok", false }, { "error", e.Message } }));
    }
  }

  static string Ascii(string s) {
    var b = new StringBuilder(s.Length + 64);
    foreach (char c in s) { if (c >= 0x20 && c <= 0x7e) b.Append(c); else b.Append("\\u").Append(((int)c).ToString("x4")); }
    return b.ToString();
  }

  static T Get<T>(Dictionary<string, object> body, string key, T other) {
    object v;
    return body.TryGetValue(key, out v) && v is T ? (T)v : other;
  }

  static object Do(Dictionary<string, object> body) {
    string cmd = Get(body, "cmd", "");
    if (cmd == "watch") { Watch(Get(body, "on", false)); return true; }
    if (cmd == "look") return Look(Wanted(body), Get(body, "texts", false));
    if (cmd == "read") return Read(Wanted(body));
    Lang = Get(body, "lang", "");
    if (cmd == "picture") return Picture(Wanted(body));
    if (cmd == "paper") return Paper(Get(body, "data", ""), Get(body, "turn", 0));
    stopped = false;
    GetCursorPos(out start);
    var h = new IntPtr(long.Parse(Get(body, "hwnd", "0")));
    if (!IsWindow(h)) throw new Trouble("gone");
    switch (cmd) {
      case "click": Click(Get(body, "how", "click"), Item(body), h); return true;
      case "type": Type(body.ContainsKey("n") ? Item(body) : null, h, Get(body, "text", ""), Get(body, "clear", false)); return true;
      case "focused": return Focused(h);
      case "keys": Front(h); Check(h); Chord(((object[])body["keys"]).Select(x => (ushort)(int)x).ToArray()); return true;
      case "scroll": Scroll(h, Get(body, "to", "down")); return true;
      default: throw new Trouble("unknown");
    }
  }

  // ---- Stopping: Esc twice at any time, or the user's own mouse while Pilot is working ----

  static volatile bool watching, stopped;
  static long quietUntil;
  static POINT start;

  static void Watch(bool on) {
    if (on == watching) return;
    watching = on;
    if (!on) return;
    var t = new Thread(() => {
      bool was = false; long last = -10000;
      while (watching) {
        bool down = (GetAsyncKeyState(0x1B) & 0x8000) != 0;
        long now = Environment.TickCount;
        if (down && !was && now > quietUntil) {
          if (now - last < 700) { stopped = true; last = -10000; Console.Out.WriteLine("{\"event\":\"stop\"}"); } else last = now;
        }
        was = down;
        Thread.Sleep(30);
      }
    });
    t.IsBackground = true;
    t.Start();
  }

  // Before every small step: the user has not taken over and the keys still go to the right window.
  static void Check(IntPtr h) {
    if (stopped) throw new Trouble("stopped");
    POINT p;
    if (GetCursorPos(out p) && Math.Abs(p.X - start.X) + Math.Abs(p.Y - start.Y) > 24) throw new Trouble("moved");
    var front = GetForegroundWindow();
    if (h != IntPtr.Zero && front != h && GetWindow(front, 4) != h) throw new Trouble("front");
  }

  // ---- Windows ----

  static string Text(IntPtr h) { var s = new StringBuilder(512); GetWindowText(h, s, 512); return s.ToString(); }
  static string Class(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
  static uint Pid(IntPtr h) { uint pid; GetWindowThreadProcessId(h, out pid); return pid; }

  static bool Usable(IntPtr h, int skip) {
    int cloaked;
    if (h == IntPtr.Zero || !IsWindowVisible(h) || IsIconic(h) || Pid(h) == skip) return false;
    if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return false;
    string c = Class(h);
    return c != "Progman" && c != "WorkerW" && c != "Shell_TrayWnd" && c != "Shell_SecondaryTrayWnd" && Text(h) != "";
  }

  // The window the user is working in. If Velmor itself is in front, the one right behind it;
  // small always-on-top helpers do not count.
  static IntPtr Target(int skip) {
    IntPtr front = GetAncestor(GetForegroundWindow(), 2);
    if (Usable(front, skip)) return front;
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      int style = GetWindowLong(h, -20);
      if (!Usable(h, skip) || (style & (0x8 | 0x80 | 0x08000000)) != 0) return true;
      found = h;
      return false;
    }, IntPtr.Zero);
    return found;
  }

  // A job goes on in the window it started in; otherwise the window in front.
  static IntPtr Wanted(Dictionary<string, object> body) {
    var h = new IntPtr(long.Parse(Get(body, "hwnd", "0")));
    if (h == IntPtr.Zero) return Target(Get(body, "skip", 0));
    if (!Usable(h, 0)) throw new Trouble("gone");
    return h;
  }

  // Open menus and lists are windows of their own.
  static List<IntPtr> Popups(IntPtr h) {
    var list = new List<IntPtr>();
    uint pid = Pid(h);
    EnumWindows((w, l) => {
      if (w == h) return false; // Everything below the window is hidden behind it.
      if (IsWindowVisible(w) && Pid(w) == pid && (Class(w) == "#32768" || GetWindow(w, 4) == h)) list.Add(w);
      return true;
    }, IntPtr.Zero);
    return list;
  }

  static string PathOf(uint pid) {
    IntPtr p = OpenProcess(0x1000, false, pid);
    if (p == IntPtr.Zero) return "";
    var name = new StringBuilder(1024); int n = 1024;
    bool ok = QueryFullProcessImageName(p, 0, name, ref n);
    CloseHandle(p);
    return ok ? name.ToString() : "";
  }

  static Dictionary<string, object> About(IntPtr h) {
    uint pid = Pid(h);
    RECT r; GetWindowRect(h, out r);
    return new Dictionary<string, object> { { "hwnd", h.ToInt64().ToString() }, { "pid", (int)pid }, { "path", PathOf(pid) }, { "title", Text(h) },
      { "x", r.L }, { "y", r.T }, { "w", r.R - r.L }, { "h", r.B - r.T } };
  }

  static void Front(IntPtr h) {
    if (GetForegroundWindow() == h) return;
    uint mine = GetCurrentThreadId(), pid, other = GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    AttachThreadInput(mine, other, true);
    BringWindowToTop(h);
    SetForegroundWindow(h);
    AttachThreadInput(mine, other, false);
    for (int i = 0; i < 15 && GetForegroundWindow() != h; i++) Thread.Sleep(30);
    if (GetForegroundWindow() != h) throw new Trouble("front");
  }

  // ---- What is in the window ----

  static readonly Dictionary<ControlType, string> Kinds = new Dictionary<ControlType, string> {
    { ControlType.Button, "button" }, { ControlType.SplitButton, "button" }, { ControlType.Hyperlink, "link" }, { ControlType.Edit, "edit" }, { ControlType.Document, "document" },
    { ControlType.ComboBox, "combo" }, { ControlType.CheckBox, "check" }, { ControlType.RadioButton, "radio" }, { ControlType.TabItem, "tab" }, { ControlType.MenuItem, "menu" },
    { ControlType.ListItem, "item" }, { ControlType.TreeItem, "item" }, { ControlType.DataItem, "item" },
  };
  const int MOST = 700;
  static List<AutomationElement> items = new List<AutomationElement>();
  static int look;
  static IntPtr known;

  static AutomationElementCollection Find(IntPtr h, bool texts) {
    var types = Kinds.Keys.Concat(texts ? new[] { ControlType.Text, ControlType.Image } : new ControlType[0])
      .Select(t => (Condition)new PropertyCondition(AutomationElement.ControlTypeProperty, t)).ToArray();
    var want = new AndCondition(new PropertyCondition(AutomationElement.IsOffscreenProperty, false), new OrCondition(types));
    var cache = new CacheRequest();
    foreach (var p in new[] { AutomationElement.NameProperty, AutomationElement.ControlTypeProperty, AutomationElement.BoundingRectangleProperty,
      AutomationElement.IsPasswordProperty, AutomationElement.IsEnabledProperty, AutomationElement.HelpTextProperty }) cache.Add(p);
    using (cache.Activate()) return AutomationElement.FromHandle(h).FindAll(TreeScope.Descendants, want);
  }

  static bool Web(IntPtr h) { return Class(h).StartsWith("Chrome_WidgetWin"); }

  // Browsers and Electron programs build the page's list only after the first question.
  static AutomationElementCollection Settle(IntPtr h, bool texts) {
    var found = Find(h, texts);
    for (int i = 0, calm = 0; i < 8 && calm < 2; i++) {
      Thread.Sleep(250);
      var next = Find(h, texts);
      calm = next.Count == found.Count ? calm + 1 : 0;
      found = next;
    }
    return found;
  }

  static object Look(IntPtr h, bool texts) {
    if (h == IntPtr.Zero) return null;
    var reply = About(h);
    var all = new List<AutomationElement>();
    foreach (var w in Popups(h)) all.AddRange(Find(w, texts).Cast<AutomationElement>());
    var found = Find(h, texts);
    if (known != h && Web(h)) found = Settle(h, texts);
    known = h;
    all.AddRange(found.Cast<AutomationElement>());
    items = new List<AutomationElement>();
    look++;
    var list = new List<object>();
    foreach (var e in all) {
      if (items.Count >= MOST) break;
      var c = e.Cached;
      var r = c.BoundingRectangle;
      if (r.IsEmpty || r.Width < 3 || r.Height < 3) continue;
      string name = (c.Name ?? "").Trim();
      if (name == "") name = (c.HelpText ?? "").Trim();
      string kind;
      if (!Kinds.TryGetValue(c.ControlType, out kind)) kind = "text";
      if (name == "" && kind != "edit" && kind != "document" && kind != "combo") continue;
      var d = new Dictionary<string, object> { { "n", items.Count }, { "name", name.Length > 160 ? name.Substring(0, 160) : name }, { "kind", kind },
        { "x", (int)r.X }, { "y", (int)r.Y }, { "w", (int)r.Width }, { "h", (int)r.Height } };
      if (c.IsPassword) d["password"] = true;
      if (!c.IsEnabled) d["off"] = true;
      list.Add(d);
      items.Add(e);
    }
    reply["look"] = look;
    reply["items"] = list;
    return reply;
  }

  static AutomationElement Item(Dictionary<string, object> body) {
    int n = Get(body, "n", -1);
    if (Get(body, "look", 0) != look || n < 0 || n >= items.Count) throw new Trouble("gone");
    return items[n];
  }

  // ---- Using it ----

  static void Send(params INPUT[] list) {
    if (SendInput((uint)list.Length, list, Marshal.SizeOf(typeof(INPUT))) == 0) throw new Trouble("blocked");
  }
  static INPUT Mouse(uint flags, int data) { var i = new INPUT(); i.u.m.flags = flags; i.u.m.data = data; return i; }
  static INPUT Key(ushort vk, ushort scan, uint flags) { var i = new INPUT { type = 1 }; i.u.k.vk = vk; i.u.k.scan = scan; i.u.k.flags = flags; return i; }
  static uint Far(ushort vk) { return vk >= 0x21 && vk <= 0x2E ? 1u : 0u; }

  static void Chord(ushort[] keys) {
    quietUntil = Environment.TickCount + 250; // Pilot's own Esc is not the user's.
    Send(keys.Select(k => Key(k, 0, Far(k))).Concat(keys.Reverse().Select(k => Key(k, 0, Far(k) | 2))).ToArray());
    Thread.Sleep(40);
  }

  // Some buttons open a window and answer only after it closes; do not wait for that.
  static void Quick(Action act) {
    Exception failed = null;
    var t = new Thread(() => { try { act(); } catch (Exception e) { failed = e; } });
    t.IsBackground = true;
    t.SetApartmentState(ApartmentState.MTA);
    t.Start();
    if (t.Join(1500) && failed != null) throw failed;
  }

  static void Click(string how, AutomationElement e, IntPtr h) {
    var c = e.Current;
    if (!c.IsEnabled) throw new Trouble("disabled");
    Front(h);
    Check(h);
    var type = c.ControlType;
    bool line = type == ControlType.ListItem || type == ControlType.TreeItem || type == ControlType.DataItem;
    bool row = line || type == ControlType.TabItem || type == ControlType.RadioButton;
    bool stretched = line && Stretched(h);
    object p;
    // Many lists do not notice a selection made from outside, but they do notice a click.
    if (how == "click" && line && !stretched) { try { Press(how, e, h); return; } catch (Trouble t) { if (t.Message != "covered") throw; } }
    if (how == "click" && type != ControlType.Edit && type != ControlType.Document) {
      if (row && e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out p)) { Quick(((SelectionItemPattern)p).Select); return; }
      if (e.TryGetCurrentPattern(InvokePattern.Pattern, out p)) { Quick(((InvokePattern)p).Invoke); return; }
      if (e.TryGetCurrentPattern(TogglePattern.Pattern, out p)) { Quick(((TogglePattern)p).Toggle); return; }
      if (e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out p)) {
        var x = (ExpandCollapsePattern)p;
        if (x.Current.ExpandCollapseState == ExpandCollapseState.Expanded) Quick(x.Collapse); else Quick(x.Expand);
        return;
      }
    }
    if (how == "double" && row && e.TryGetCurrentPattern(InvokePattern.Pattern, out p)) { Quick(((InvokePattern)p).Invoke); return; }
    if (stretched) throw new Trouble("old");
    Press(how, e, h);
  }

  // Windows stretches old programs on scaled screens and reports their rows a little off.
  static bool Stretched(IntPtr h) {
    uint x, y;
    return GetAwarenessFromDpiAwarenessContext(GetWindowDpiAwarenessContext(h)) == 0 && GetDpiForMonitor(MonitorFromWindow(h, 2), 0, out x, out y) == 0 && x != 96;
  }

  // The real mouse, only where a program offers no other way; it goes back to where the user left it.
  static void Press(string how, AutomationElement e, IntPtr h) {
    var r = e.Current.BoundingRectangle;
    if (r.IsEmpty) throw new Trouble("gone");
    var at = new POINT { X = (int)(r.X + r.Width / 2), Y = (int)(r.Y + r.Height / 2) };
    var under = GetAncestor(WindowFromPoint(at), 2);
    if (under != h && GetWindow(under, 4) != h || !Hits(at, e)) throw new Trouble("covered");
    Check(h);
    uint down = how == "right" ? 8u : 2u, up = how == "right" ? 16u : 4u;
    SetCursorPos(at.X, at.Y);
    Send(Mouse(1, 0));
    Thread.Sleep(20);
    for (int i = 0; i < (how == "double" ? 2 : 1); i++) { Send(Mouse(down, 0)); Send(Mouse(up, 0)); Thread.Sleep(40); }
    SetCursorPos(start.X, start.Y);
  }

  // Something else may lie on top of it; never press that instead.
  static bool Hits(POINT at, AutomationElement e) {
    var seen = AutomationElement.FromPoint(new System.Windows.Point(at.X, at.Y));
    for (int i = 0; seen != null && i < 8; i++) {
      if (Automation.Compare(seen, e)) return true;
      seen = TreeWalker.RawViewWalker.GetParent(seen);
    }
    return false;
  }

  static bool Writable(AutomationElement e) {
    var t = e.Current.ControlType;
    object p;
    if (e.TryGetCurrentPattern(ValuePattern.Pattern, out p)) return !((ValuePattern)p).Current.IsReadOnly && (t == ControlType.Edit || t == ControlType.ComboBox || t == ControlType.Document || t == ControlType.Custom || t == ControlType.Group);
    return t == ControlType.Edit || t == ControlType.Document;
  }

  static object Focused(IntPtr h) {
    Front(h);
    var e = AutomationElement.FocusedElement;
    if (e == null) return null;
    var c = e.Current;
    string kind;
    return new Dictionary<string, object> { { "name", c.Name ?? "" }, { "kind", Kinds.TryGetValue(c.ControlType, out kind) ? kind : "other" }, { "password", c.IsPassword } };
  }

  static void Type(AutomationElement e, IntPtr h, string text, bool clear) {
    Front(h);
    if (e != null) {
      if (e.Current.IsPassword) throw new Trouble("password");
      if (!e.Current.IsEnabled) throw new Trouble("disabled");
      try { e.SetFocus(); } catch (InvalidOperationException) { }
      Thread.Sleep(80);
      if (!Inside(e)) { Press("click", e, h); Thread.Sleep(120); }
      if (!Inside(e)) throw new Trouble("focus");
    }
    var f = AutomationElement.FocusedElement;
    if (f == null || f.Current.ProcessId != (int)Pid(h) && !Class(h).StartsWith("ApplicationFrame")) throw new Trouble("focus");
    if (f.Current.IsPassword) throw new Trouble("password");
    if (!Writable(f)) throw new Trouble("nofield");
    Check(h);
    if (clear) Chord(new ushort[] { 0x11, 0x41 });
    // In small pieces, so the user can stop it halfway. A line break would send a message in many programs.
    string flat = text.Replace("\r", "").Replace('\n', ' ');
    for (int i = 0; i < flat.Length; i += 6) {
      Check(h);
      Send(flat.Substring(i, Math.Min(6, flat.Length - i)).SelectMany(ch => new[] { Key(0, ch, 4), Key(0, ch, 6) }).ToArray());
      Thread.Sleep(18);
    }
  }

  static bool Inside(AutomationElement e) {
    var f = AutomationElement.FocusedElement;
    if (f == null) return false;
    if (Automation.Compare(e, f)) return true;
    var a = e.Current.BoundingRectangle; var b = f.Current.BoundingRectangle;
    return !a.IsEmpty && !b.IsEmpty && f.Current.ProcessId == e.Current.ProcessId && a.IntersectsWith(b) && b.Width <= a.Width * 1.3 && b.Height <= a.Height * 1.6;
  }

  static void Scroll(IntPtr h, string to) {
    // Only things that hold others can scroll; asking every row and button would take seconds.
    var holders = new[] { ControlType.Document, ControlType.List, ControlType.Pane, ControlType.Tree, ControlType.DataGrid, ControlType.Table, ControlType.Group, ControlType.Custom, ControlType.Edit, ControlType.Window, ControlType.Tab };
    var can = new AndCondition(new OrCondition(holders.Select(t => (Condition)new PropertyCondition(AutomationElement.ControlTypeProperty, t)).ToArray()), new PropertyCondition(AutomationElement.IsScrollPatternAvailableProperty, true),
      new PropertyCondition(ScrollPattern.VerticallyScrollableProperty, true), new PropertyCondition(AutomationElement.IsOffscreenProperty, false));
    AutomationElement best = null; double size = 0;
    AutomationElementCollection found;
    var cache = new CacheRequest();
    cache.Add(AutomationElement.BoundingRectangleProperty);
    using (cache.Activate()) found = AutomationElement.FromHandle(h).FindAll(TreeScope.Subtree, can);
    foreach (AutomationElement e in found) {
      var r = e.Cached.BoundingRectangle;
      if (!r.IsEmpty && r.Width * r.Height > size) { size = r.Width * r.Height; best = e; }
    }
    bool down = to == "down" || to == "bottom";
    if (best != null) {
      var p = (ScrollPattern)best.GetCurrentPattern(ScrollPattern.Pattern);
      double before = p.Current.VerticalScrollPercent;
      if (to == "top" || to == "bottom") p.SetScrollPercent(ScrollPattern.NoScroll, down ? 100 : 0);
      else p.ScrollVertical(down ? ScrollAmount.LargeIncrement : ScrollAmount.LargeDecrement);
      Thread.Sleep(120);
      if (Math.Abs(p.Current.VerticalScrollPercent - before) > 0.01) return;
      if (down ? before > 99.5 : before < 0.5) throw new Trouble("end");
    }
    // The wheel, over the middle of the window.
    RECT w;
    if (!GetWindowRect(h, out w)) throw new Trouble("gone");
    Front(h);
    Check(h);
    var at = new POINT { X = (w.L + w.R) / 2, Y = (w.T + w.B) / 2 };
    if (GetAncestor(WindowFromPoint(at), 2) != h) throw new Trouble("covered");
    SetCursorPos(at.X, at.Y);
    for (int i = 0; i < (to == "top" || to == "bottom" ? 40 : 5); i++) { Send(Mouse(0x0800, down ? -120 : 120)); Thread.Sleep(12); }
    Thread.Sleep(60);
    SetCursorPos(start.X, start.Y);
  }

  // ---- Reading ----

  // The words on the window as they are shown, never the contents of password fields.
  static object Read(IntPtr h) {
    if (h == IntPtr.Zero) return null;
    var reply = About(h);
    var root = AutomationElement.FromHandle(h);
    bool web = Web(h);
    if (web && known != h) Settle(h, false);
    known = h;
    var shown = new PropertyCondition(AutomationElement.IsOffscreenProperty, false);
    Condition page = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Document);
    if (!web) page = new OrCondition(page, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit));
    AutomationElement best = null; double size = 0;
    foreach (AutomationElement e in root.FindAll(TreeScope.Subtree, new AndCondition(shown, page))) {
      var c = e.Current; var r = c.BoundingRectangle;
      if (c.IsPassword || r.IsEmpty || r.Width * r.Height <= size) continue;
      size = r.Width * r.Height; best = e;
    }
    if (size < 0.2 * (int)reply["w"] * (int)reply["h"]) best = null;
    var parts = new List<object>();
    object p;
    if (best != null && !web && best.TryGetCurrentPattern(TextPattern.Pattern, out p)) {
      var pattern = (TextPattern)p;
      string text = string.Join("\n", pattern.GetVisibleRanges().Select(x => x.GetText(20000)).ToArray());
      if (text.Trim() == "") text = pattern.DocumentRange.GetText(20000);
      foreach (string line in text.Replace('\r', '\n').Split('\n')) if (line.Trim() != "") parts.Add(new Dictionary<string, object> { { "t", line.Trim() } });
    }
    if (parts.Count == 0) {
      var cache = new CacheRequest();
      cache.Add(AutomationElement.NameProperty); cache.Add(AutomationElement.BoundingRectangleProperty); cache.Add(AutomationElement.ControlTypeProperty);
      Condition said = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Text);
      if (web) said = new OrCondition(said, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Hyperlink));
      AutomationElementCollection found;
      using (cache.Activate()) found = (web && best != null ? best : root).FindAll(TreeScope.Descendants, new AndCondition(shown, said));
      int length = 0;
      foreach (AutomationElement e in found) {
        string t = (e.Cached.Name ?? "").Trim();
        var r = e.Cached.BoundingRectangle;
        if (t == "" || r.IsEmpty || r.Width < 2 || r.Height < 2) continue;
        var part = new Dictionary<string, object> { { "t", t.Length > 2000 ? t.Substring(0, 2000) : t }, { "x", (int)r.X }, { "y", (int)r.Y }, { "w", (int)r.Width }, { "h", (int)r.Height } };
        if (e.Cached.ControlType == ControlType.Hyperlink) part["link"] = true;
        parts.Add(part);
        if ((length += t.Length) > 20000 || parts.Count > 1500) break;
      }
    }
    reply["parts"] = parts;
    return reply;
  }

  // ---- Picture of one window for Windows' own text recognition; kept in memory only ----

  public static byte[] Pixels, Small;
  public static int PixelWidth, PixelHeight;
  public static string Lang = "";

  static object Picture(IntPtr h) {
    var reply = About(h);
    int w = Math.Min((int)reply["w"], 6000), t = Math.Min((int)reply["h"], 6000);
    if (w < 40 || t < 40) throw new Trouble("gone");
    using (var bmp = new Bitmap(w, t, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(bmp)) {
        IntPtr dc = g.GetHdc();
        // Only this window is drawn, so nothing of the windows around or above it gets in.
        bool ok = PrintWindow(h, dc, 2);
        g.ReleaseHdc(dc);
        if (!ok) throw new Trouble("blocked");
      }
      Pixels = Bytes(bmp);
    }
    PixelWidth = w; PixelHeight = t;
    return reply;
  }

  static byte[] Bytes(Bitmap bmp) {
    var data = bmp.LockBits(new Rectangle(0, 0, bmp.Width, bmp.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    var bytes = new byte[bmp.Width * bmp.Height * 4];
    Marshal.Copy(data.Scan0, bytes, 0, bytes.Length);
    bmp.UnlockBits(data);
    for (int i = 3; i < bytes.Length; i += 4) bytes[i] = 255;
    return bytes;
  }

  static byte[] Scaled(Image from, int w, int t) {
    using (var bmp = new Bitmap(w, t, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(bmp)) {
        g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
        g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.Half;
        g.DrawImage(from, 0, 0, w, t);
      }
      return Bytes(bmp);
    }
  }

  // A sheet of paper held up to the camera, read twice: as it is and twice as large. Only true letters come out the same.
  static object Paper(string data, int turn) {
    using (var bytes = new MemoryStream(Convert.FromBase64String(data)))
    using (var sheet = Image.FromStream(bytes)) {
      if (sheet.Width < 40 || sheet.Height < 40 || sheet.Width > 4096 || sheet.Height > 4096) throw new Trouble("gone");
      if (turn != 0) sheet.RotateFlip(turn == 90 ? RotateFlipType.Rotate90FlipNone : turn == 180 ? RotateFlipType.Rotate180FlipNone : RotateFlipType.Rotate270FlipNone);
      Small = Scaled(sheet, sheet.Width, sheet.Height);
      PixelWidth = sheet.Width * 2; PixelHeight = sheet.Height * 2;
      Pixels = Scaled(sheet, PixelWidth, PixelHeight);
    }
    return new Dictionary<string, object>();
  }
}
'@

Add-Type -TypeDefinition $source -ReferencedAssemblies UIAutomationClient, UIAutomationTypes, WindowsBase, System.Core, System.Drawing, System.Web.Extensions

# Windows' own text recognition, on this computer. Loaded the first time it is needed.
function Wait-Result($operation, [Type]$type) {
  $task = $script:asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  if (-not $task.Wait(10000)) { throw 'slow' }
  $task.Result
}
function Read-Picture([byte[]]$pixels, [int]$wide, [int]$high) {
  if (-not $script:engines) {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    [void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
    [void][Windows.Graphics.Imaging.SoftwareBitmap, Windows.Foundation, ContentType = WindowsRuntime]
    $script:asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters().Count -eq 1 } | Select-Object -First 1
    [void][Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
    $script:engines = @{}
  }
  # Velmor's own language first: the first language of Windows may be another one, and then its letters are read wrong.
  $lang = [Pilot]::Lang
  if (-not $script:engines[$lang]) {
    if ($lang -match '^[a-z]{2}$') { $script:engines[$lang] = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language $lang)) }
    if (-not $script:engines[$lang]) { $script:engines[$lang] = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
    if (-not $script:engines[$lang]) { throw 'noocr' }
  }
  $buffer = [System.Runtime.InteropServices.WindowsRuntime.WindowsRuntimeBufferExtensions]::AsBuffer($pixels)
  $picture = [Windows.Graphics.Imaging.SoftwareBitmap]::CreateCopyFromBuffer($buffer, [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, $wide, $high)
  try {
    $found = Wait-Result ($script:engines[$lang].RecognizeAsync($picture)) ([Windows.Media.Ocr.OcrResult])
    @(foreach ($line in $found.Lines) {
      $parts = @($line.Words); $box = $parts[0].BoundingRect; $end = $parts[-1].BoundingRect
      @{ t = $line.Text; x = [int]$box.X; y = [int]$box.Y; w = [int]($end.X + $end.Width - $box.X); h = [int]$box.Height }
    })
  } finally { $picture.Dispose() }
}
# Which of Velmor's languages can Windows read here? A sheet may be written in another one than Velmor speaks.
function Get-ReadLanguages {
  if ($null -eq $script:known) { $script:known = @('tr', 'de', 'en' | Where-Object { [Windows.Media.Ocr.OcrEngine]::IsLanguageSupported((New-Object Windows.Globalization.Language $_)) }) }
  $script:known
}
function Out-Ascii([string]$json) { [regex]::Replace($json, '[^\x20-\x7e]', { param($m) '\u{0:x4}' -f [int]$m.Value[0] }) }

while ($null -ne ($line = [Console]::In.ReadLine())) {
  if (-not $line.Trim()) { continue }
  $reply = [Pilot]::Run($line)
  if ([Pilot]::Pixels) {
    # The window's picture was taken: answer with the text in it.
    $about = $reply | ConvertFrom-Json
    try {
      $lines = @(Read-Picture ([Pilot]::Pixels) ([Pilot]::PixelWidth) ([Pilot]::PixelHeight))
      $about.result | Add-Member -NotePropertyName parts -NotePropertyValue $lines
      if ([Pilot]::Small) {
        $about.result | Add-Member -NotePropertyName again -NotePropertyValue @(Read-Picture ([Pilot]::Small) ([Pilot]::PixelWidth / 2) ([Pilot]::PixelHeight / 2))
        $about.result | Add-Member -NotePropertyName langs -NotePropertyValue @(Get-ReadLanguages)
      }
      $reply = Out-Ascii ($about | ConvertTo-Json -Depth 6 -Compress)
    } catch { $reply = Out-Ascii (@{ id = $about.id; ok = $false; error = "$($_.Exception.Message)" } | ConvertTo-Json -Compress) }
    [Pilot]::Pixels = [Pilot]::Small = $null
  }
  [Console]::Out.WriteLine($reply)
}
