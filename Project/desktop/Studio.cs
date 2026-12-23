using System;
using System.Linq;
using System.IO;
using System.IO.Compression;
using System.Drawing;
using System.Drawing.Imaging;
using System.Diagnostics;
using System.Globalization;
using System.Collections.Generic;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Reflection;
[assembly:AssemblyTitle("弦境 FretFlow")]
[assembly:AssemblyProduct("弦境 · 吉他 钢琴 小提琴 尤克里里 架子鼓练习室")]
[assembly:AssemblyDescription("本机音视频扒谱、编配与跟练")]
[assembly:AssemblyVersion("2.2.0.0")]

static class FretFlow {
    // Set when Windows ends the session, so nothing is started on the way out.
    internal static bool SessionEnding;
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr mode);
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    public static void Run(string[] args) {
        CoreWebView2Environment.SetLoaderDllFolderPath(Launch.Assets);
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch {}
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Studio(args));
    }
}

sealed class Studio : Form {
    const string Host = "studio.fretflow.local";
    const string LibraryHost = "audio.fretflow.local";
    static readonly string Root=Launch.Assets;
    static readonly string[] Assets={"score.json","original.mp3","guitar.mp3","backing.mp3"};
    static readonly UTF8Encoding Utf8=new UTF8Encoding(false);
    readonly WebView2 view=new WebView2();
    readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=33554432};
    readonly string home,library;
    CoreWebView2 core;
    Process task;
    string picked, activeDir;
    bool fullscreen, closing, cancelled, started;
    FormWindowState normalState;
    Rectangle normalBounds;
    bool qa=false;
    string shots="";
    string[] argv;
#if QA
    static readonly bool Framed=false;
#else
    // Native resizable frame: snap, drag to restore, Win+arrows, edge resizing.
    static readonly bool Framed=true;
#endif
    WindowPrefs win=new WindowPrefs();
    NotifyIcon tray;
    ThumbBar thumb;
    // What the tray tooltip, the thumbnail buttons and the media keys reflect.
    string songTitle="",updateReady,balloonAction;
    bool playing,keysHeld,keyPaused;
    int analyzing=-1;
    Timer keyTimer;
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int RegisterWindowMessage(string name);
    static readonly int TaskbarButtonCreated=RegisterWindowMessage("TaskbarButtonCreated");
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h,int id,uint mods,uint vk);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h,int id);
    // Play/pause, previous track, next track.
    static readonly uint[] MediaKeyCodes={0xB3,0xB1,0xB0};
    const int MediaKeyId=0x4646;
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h,int msg,IntPtr w,IntPtr l);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h,int cmd);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int cx,int cy,uint flags);
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h,int attr,ref int value,int size);
    [StructLayout(LayoutKind.Sequential)] struct RECT{public int Left,Top,Right,Bottom;}
    [DllImport("kernel32.dll")] static extern IntPtr CreateJobObject(IntPtr a,string b);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job,int info,IntPtr data,uint size);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr obj);
    IntPtr job=IntPtr.Zero;
    void SetJob(Process process) {
        // Win64 JOBOBJECT_EXTENDED_LIMIT_INFORMATION, kill the decoder with its worker.
        job=CreateJobObject(IntPtr.Zero,null);
        var p=Marshal.AllocHGlobal(144);
        try {
            for(int i=0;i<144;i+=4)Marshal.WriteInt32(p,i,0);
            Marshal.WriteInt32(p,16,0x2000);
            if(!SetInformationJobObject(job,9,p,144)||!AssignProcessToJobObject(job,process.Handle)){
                CloseHandle(job);job=IntPtr.Zero;
            }
        } finally {Marshal.FreeHGlobal(p);}
    }
    void StopWorker() {
        if(job!=IntPtr.Zero){CloseHandle(job);job=IntPtr.Zero;}
        try {if(task!=null&&!task.HasExited) task.Kill();} catch {}
    }
    public Studio(string[] args) {
        argv=args;
        home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"FretFlow");
        Text="弦境  ·  FretFlow";
        BackColor=Color.FromArgb(17,19,22);
        FormBorderStyle=FormBorderStyle.None;
        MinimumSize=new Size(870,590);
        var area=Screen.PrimaryScreen.WorkingArea;
        StartPosition=FormStartPosition.CenterScreen;
        Size=new Size(Math.Min(1440,(int)(area.Width*.82)),Math.Min(900,(int)(area.Height*.86)));
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        if(Framed)RestorePlacement();
#if QA
        qa=true; shots=Path.GetFullPath(args[0]);
        Directory.CreateDirectory(shots);
        home=Path.Combine(shots,"sandbox");
        WindowState=FormWindowState.Normal;
        ShowInTaskbar=false;
        StartPosition=FormStartPosition.Manual;
        Location=new Point(-10000,-10000);
        ClientSize=new Size(int.Parse(args[1]),int.Parse(args[2]));
#endif
        library=Path.Combine(home,"Library");
        Directory.CreateDirectory(library);
        view.DefaultBackgroundColor=BackColor;
        view.Dock=DockStyle.Fill;
        Controls.Add(view);
        Load+=async delegate {
            if(!qa){
                try{
                    double scale=GetDpiForWindow(Handle)/96.0;
                    MinimumSize=new Size(Math.Min(area.Width,(int)(865*scale)),Math.Min(area.Height,(int)(558*scale)));
                }catch{}
                CreateTray();
            }
            await Initialize();
        };
    }
#if QA
    // Test windows run off screen and must never take the keyboard from the person at the computer.
    protected override bool ShowWithoutActivation{get{return true;}}
#endif
    protected override CreateParams CreateParams {
        get {
            var cp=base.CreateParams; cp.Style|=0x00020000|0x00010000|0x00080000;
#if QA
            cp.ExStyle|=0x08000000; // WS_EX_NOACTIVATE, including WebView initialization
#endif
            if(Framed)cp.Style|=0x00C00000|0x00040000; // WS_CAPTION | WS_THICKFRAME, drawn as client area below
            return cp;
        }
    }
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h,out RECT r);
    protected override void SetBoundsCore(int x,int y,int w,int h,BoundsSpecified sp){
        // On restore from minimized or maximized, WinForms re-applies a size it
        // computed as if the window had a caption, growing it each time. Windows has
        // already restored the right rectangle, so that one call is skipped.
        if(Framed&&IsHandleCreated){
            for(int i=1;i<=3;i++){
                var f=new StackFrame(i,false).GetMethod();
                if(f!=null&&f.Name=="RestoreWindowBoundsIfNecessary")return;
            }
        }
        base.SetBoundsCore(x,y,w,h,sp);
    }
    protected override void SetClientSizeCore(int x,int y){
        // WinForms sizes the window from its style as if it had a caption
        // (WS_CAPTION is set for snapping), but the page draws the title bar inside
        // the client area: only the left, right and bottom borders are non-client.
        // Without this the window grows by a caption height every time WinForms
        // reapplies the client size (after restoring, after showing from the tray).
        base.SetClientSizeCore(x,y);
        if(Framed&&!fullscreen&&IsHandleCreated&&WindowState==FormWindowState.Normal){
            RECT r;
            if(GetClientRect(Handle,out r)&&(r.Right!=x||r.Bottom!=y))Size=new Size(Width-(r.Right-x),Height-(r.Bottom-y));
        }
    }
    protected override void OnHandleCreated(EventArgs e){
        base.OnHandleCreated(e);
        if(!Framed)return;
        // Dark DWM border and rounded corners on Windows 11; ignored elsewhere.
        try{int on=1;DwmSetWindowAttribute(Handle,20,ref on,4);int round=2;DwmSetWindowAttribute(Handle,33,ref round,4);}catch{}
    }
    protected override void WndProc(ref Message m) {
        if(Framed&&m.Msg==0x83&&m.WParam!=IntPtr.Zero){
            // WM_NCCALCSIZE: keep the invisible left/right/bottom resize borders and
            // the DWM shadow, give the caption to the page (it draws its own title bar).
            if(fullscreen){m.Result=IntPtr.Zero;return;}
            var before=(RECT)Marshal.PtrToStructure(m.LParam,typeof(RECT));
            base.WndProc(ref m);
            var after=(RECT)Marshal.PtrToStructure(m.LParam,typeof(RECT));
            // Maximized windows overhang the monitor by the frame width on every side.
            after.Top=before.Top+(IsZoomed(Handle)?after.Left-before.Left:0);
            Marshal.StructureToPtr(after,m.LParam,false);
            m.Result=IntPtr.Zero;return;
        }
        if(m.Msg==Launch.ShowMessage&&Launch.ShowMessage!=0){
            Reveal();
            // A file opened with 启动弦境.exe while this window was running.
            if(started&&!qa){var handed=Inbox.Take(home);if(handed!=null)Pick(handed);}
            return;
        }
        if(m.Msg==TaskbarButtonCreated&&TaskbarButtonCreated!=0&&!qa){
            try{
                if(thumb==null)thumb=new ThumbBar((int)Math.Round(16*GetDpiForWindow(Handle)/96.0));
                thumb.Attach(Handle);
            }catch(Exception e){Log("thumbbar: "+e.Message);thumb=null;}
        }
        if(m.Msg==0x0111&&thumb!=null&&(((long)m.WParam>>16)&0xFFFF)==ThumbBar.Clicked){
            // WM_COMMAND from a thumbnail button.
            int button=(int)((long)m.WParam&0xFFFF);
            if(button==ThumbBar.Play)Post(new{type="togglePlay"});
            else Post(new{type="phrase",dir=button==ThumbBar.Prev?-1:1});
            return;
        }
        if(m.Msg==0x0312&&keysHeld){
            // WM_HOTKEY: a media key while a song plays (see MediaKeys).
            int key=m.WParam.ToInt32()-MediaKeyId;
            if(key==0){if(playing)keyPaused=true;Post(new{type="togglePlay"});}
            else if(key==1||key==2)Post(new{type="phrase",dir=key==1?-1:1});
            return;
        }
        if(m.Msg==0x0319){
            // WM_APPCOMMAND: media keys while this window has the keyboard.
            int cmd=(int)(((long)m.LParam>>16)&0x0FFF);
            if(cmd==14||(cmd==46&&!playing)||((cmd==47||cmd==13)&&playing)){Post(new{type="togglePlay"});m.Result=(IntPtr)1;return;}
            if(cmd==11||cmd==12){Post(new{type="phrase",dir=cmd==12?-1:1});m.Result=(IntPtr)1;return;}
        }
        if(Framed&&m.Msg==0x84&&!fullscreen&&WindowState==FormWindowState.Normal){
            // Use the whole invisible border outside the client area for resizing,
            // with generous corners.
            base.WndProc(ref m);
            int code=m.Result.ToInt32();
            if(code==1||code==0||(code>=10&&code<=17)){
                long l=m.LParam.ToInt64();
                var p=new Point((short)(l&0xFFFF),(short)((l>>16)&0xFFFF));
                var c=RectangleToScreen(ClientRectangle);
                if(Bounds.Contains(p)&&!c.Contains(p)){
                    int corner=Math.Max(16,(c.Left-Bounds.Left)*2);
                    bool left=p.X<c.Left,right=p.X>=c.Right,bottom=p.Y>=c.Bottom;
                    if(bottom)code=p.X<c.Left+corner?16:p.X>=c.Right-corner?17:15;
                    else if(left)code=p.Y>=c.Bottom-corner?16:10;
                    else if(right)code=p.Y>=c.Bottom-corner?17:11;
                    m.Result=(IntPtr)code;
                }
            }
            return;
        }
        base.WndProc(ref m);
    }
    protected override void OnResize(EventArgs e){
        base.OnResize(e);
        if(started)Post(new{type="window",maximized=WindowState==FormWindowState.Maximized,fullscreen=fullscreen,resizable=Framed&&WindowState==FormWindowState.Normal&&!fullscreen});
    }
    protected override void OnFormClosing(FormClosingEventArgs e){
        if(e.CloseReason==CloseReason.WindowsShutDown)FretFlow.SessionEnding=true;
        if(!closing && started && !qa && e.CloseReason==CloseReason.UserClosing){
            e.Cancel=true;RequestClose(false);return;
        }
        closing=true;
        if(closeTimer!=null)closeTimer.Stop();
        if(Framed)SavePlacement();
        if(tray!=null){tray.Visible=false;tray.Dispose();tray=null;}
        if(keyTimer!=null)keyTimer.Stop();
        MediaKeys(false);
        if(thumb!=null){thumb.Dispose();thumb=null;}
        StopWorker(); base.OnFormClosing(e);
    }
    Timer closeTimer;
    // The × button, Alt+F4, the taskbar and the tray menu all come here.
    void RequestClose(bool quit){
        string action=quit?"quit":win.Close;
        if(action=="tray"){HideToTray();return;}
        Reveal();
        if(closeTimer!=null){closeTimer.Stop();closeTimer.Dispose();}
        Post(new{type="beforeClose",busy=task!=null,ask=action=="ask"});
        // The page answers with stay/quit/tray; ask natively if it does not.
        var fallback=new Timer{Interval=3000};
        fallback.Tick+=delegate {fallback.Stop();if(!closing&&!IsDisposed) {
            if(MessageBox.Show(this,"仍要退出弦境吗？","弦境",MessageBoxButtons.YesNo)==DialogResult.Yes){closing=true;Close();}
        }};
        closeTimer=fallback; fallback.Start();
    }
    void CreateTray(){
        var menu=new ContextMenuStrip();
        var open=new ToolStripMenuItem("打开弦境",null,delegate{Reveal();}){Font=new Font(menu.Font,FontStyle.Bold)};
        var play=new ToolStripMenuItem("播放 / 暂停",null,delegate{Post(new{type="togglePlay"});});
        var onClose=new ToolStripMenuItem("点击 × 时");
        var choices=new[]{new[]{"ask","每次询问"},new[]{"tray","最小化到托盘"},new[]{"quit","直接退出"}};
        foreach(var c in choices){
            string key=c[0];
            onClose.DropDownItems.Add(new ToolStripMenuItem(c[1],null,delegate{win.Close=key;SavePrefs();}){Tag=key});
        }
        var exit=new ToolStripMenuItem("退出弦境",null,delegate{RequestClose(true);});
        var update=new ToolStripMenuItem("",null,delegate{Reveal();Post(new{type="restartUpdate"});});
        menu.Items.AddRange(new ToolStripItem[]{open,play,update,new ToolStripSeparator(),onClose,new ToolStripSeparator(),exit});
        menu.Opening+=delegate{
            foreach(ToolStripMenuItem i in onClose.DropDownItems)i.Checked=(string)i.Tag==win.Close;
            update.Visible=updateReady!=null;update.Text="重启并更新到 "+updateReady;
            play.Text=playing?"暂停":"播放";play.Enabled=songTitle.Length>0;
        };
        tray=new NotifyIcon{Icon=Icon,Text="弦境 FretFlow",ContextMenuStrip=menu,Visible=true};
        tray.MouseClick+=(s,e)=>{if(e.Button==MouseButtons.Left)Reveal();};
        tray.BalloonTipClicked+=delegate{
            var act=balloonAction;balloonAction=null;
            Reveal();
            if(act=="restart")Post(new{type="restartUpdate"});
        };
        tray.BalloonTipClosed+=delegate{balloonAction=null;};
    }
    bool Background{get{return !Visible||WindowState==FormWindowState.Minimized;}}
    void Balloon(string title,string text,string action){
        if(tray==null)return;
        balloonAction=action;
        tray.ShowBalloonTip(8000,title,text,ToolTipIcon.Info);
    }
    // Hovering the tray icon shows the song and what it is doing.
    void TrayTip(){
        if(tray==null)return;
        string head="弦境 FretFlow",state=analyzing>=0?"扒谱 "+analyzing+"%":playing?"播放中":songTitle.Length>0?"已暂停":"";
        int room=63-head.Length-(state.Length>0?state.Length+1:0)-1;
        string title=songTitle.Length>room?songTitle.Substring(0,Math.Max(0,room-1))+"…":songTitle;
        string text=head+(title.Length>0?"\n"+title:"")+(state.Length>0?"\n"+state:"");
        try{tray.Text=text.Length>63?text.Substring(0,63):text;}catch{}
    }
    // The page reports the open song and whether it plays.
    void SetStatus(string title,bool on){
        songTitle=(title??"").Trim();
        if(on!=playing){
            playing=on;
            if(thumb!=null)try{thumb.SetPlaying(Handle,on);}catch{}
            if(keyTimer!=null)keyTimer.Stop();
            if(on){keyPaused=false;MediaKeys(true);}
            else if(keyPaused){
                // Paused with the media key: the next press resumes. After half an
                // hour the keys go back to other players.
                if(keyTimer==null){keyTimer=new Timer{Interval=1800000};keyTimer.Tick+=delegate{keyTimer.Stop();keyPaused=false;if(!playing)MediaKeys(false);};}
                keyTimer.Start();
            }
            else MediaKeys(false);
        }
        TrayTip();
    }
    // The keyboard's media keys belong to FretFlow only while it plays (or was
    // paused with them), so they keep working for other players the rest of the time.
    void MediaKeys(bool on){
        if(qa||on==keysHeld||!IsHandleCreated)return;
        keysHeld=on;
        for(int i=0;i<MediaKeyCodes.Length;i++){
            if(on)RegisterHotKey(Handle,MediaKeyId+i,0x4000,MediaKeyCodes[i]); // MOD_NOREPEAT
            else UnregisterHotKey(Handle,MediaKeyId+i);
        }
    }
    void MakeShortcuts(){
        var made=new List<string>();string problem=null;
        foreach(var place in Shortcuts.Places()){
            try{Shortcuts.Create(place,Application.ExecutablePath);made.Add(place);}
            catch(Exception e){problem=e.Message;Log("shortcut: "+e.Message);}
        }
        if(made.Count==2)Post(new{type="toast",message="已添加到桌面和开始菜单。以后移动了弦境文件夹，再点一次即可更新。"});
        else if(made.Count==1)Post(new{type="toast",message="只添加到了"+(made[0]==Shortcuts.Places()[0]?"桌面":"开始菜单")+"。"});
        else Error("没能创建快捷方式："+problem);
    }
    void HideToTray(){
        if(tray==null)return;
        if(Framed)SavePlacement();
        Hide();
        Post(new{type="tray",hidden=true});
        if(!win.Tip){
            win.Tip=true;SavePrefs();
            Balloon("弦境仍在后台运行","播放和扒谱会继续。单击托盘图标回到窗口，右键可以退出，或修改点击 × 时的做法。",null);
        }
    }
    void Reveal(){
        if(qa||IsDisposed)return;
        bool wasHidden=!Visible;
        if(wasHidden)Show();
        if(WindowState==FormWindowState.Minimized)ShowWindow(Handle,9); // SW_RESTORE keeps the maximized state
        Activate();SetForegroundWindow(Handle);
        if(wasHidden)Post(new{type="tray",hidden=false});
    }
    // ---- window placement and close preference, %LOCALAPPDATA%\FretFlow\window.json ----
    string PrefsFile{get{return Path.Combine(home,"window.json");}}
    void LoadPrefs(){
        try{if(File.Exists(PrefsFile))win=json.Deserialize<WindowPrefs>(File.ReadAllText(PrefsFile,Utf8))??new WindowPrefs();}catch(Exception e){Log("window prefs: "+e.Message);}
        if(win.Close!="tray"&&win.Close!="quit")win.Close="ask";
    }
    void SavePrefs(){
        try{Directory.CreateDirectory(home);WriteAtomic(PrefsFile,json.Serialize(win));}catch(Exception e){Log("window prefs: "+e.Message);}
    }
    void RestorePlacement(){
        LoadPrefs();
        var saved=new Rectangle(win.X,win.Y,win.W,win.H);
        // Only reuse a position that is still mostly on a connected screen.
        if(win.W>=400&&win.H>=300&&Screen.AllScreens.Any(s=>{var i=Rectangle.Intersect(s.WorkingArea,saved);return i.Width>=240&&i.Height>=160;})){
            StartPosition=FormStartPosition.Manual;Bounds=saved;
        }
        if(win.Max)WindowState=FormWindowState.Maximized;
    }
    void SavePlacement(){
        if(fullscreen||!IsHandleCreated)return;
        var r=WindowState==FormWindowState.Normal?Bounds:RestoreBounds;
        if(r.Width<200||r.Height<150)return;
        win.X=r.X;win.Y=r.Y;win.W=r.Width;win.H=r.Height;win.Max=WindowState==FormWindowState.Maximized;
        SavePrefs();
    }
    static IntPtr CursorParam(){var p=Cursor.Position;return (IntPtr)((p.Y<<16)|(p.X&0xFFFF));}
    void ToggleFull(){
        if(!fullscreen){
            normalState=WindowState; normalBounds=normalState==FormWindowState.Normal?Bounds:RestoreBounds;
            Rectangle bounds=Screen.FromControl(this).Bounds;
            fullscreen=true; WindowState=FormWindowState.Normal;
            // No TopMost: clicking another window must still bring that window in front.
            Bounds=bounds;
        } else {
            fullscreen=false;
            Bounds=normalBounds; WindowState=normalState;
        }
        // Recalculate the frame for the new mode.
        SetWindowPos(Handle,IntPtr.Zero,0,0,0,0,0x0020|0x0002|0x0001|0x0004|0x0010);
        OnResize(EventArgs.Empty);
    }
    void Post(object msg) {
        if(!closing&&core!=null&&!IsDisposed)core.PostWebMessageAsJson(json.Serialize(msg));
    }
    void Error(string message){Post(new{type="error",message=message});}
    void Log(string s){
        try {File.AppendAllText(Path.Combine(home,"studio.log"),DateTime.Now.ToString("s")+" "+s+Environment.NewLine,Utf8);} catch {}
    }
    async Task<CoreWebView2Environment> Browser(CoreWebView2EnvironmentOptions options) {
        // Run the newest available runtime on Windows 11. Keep the servicing
        // channel on Windows 10 when present and never modify filesystem ACLs.
        string profile=Path.Combine(home,"WebView");
        string bundled=Path.Combine(Root,"WebView2");
        string binary=Path.Combine(bundled,"msedgewebview2.exe");
        if(!File.Exists(binary))return await CoreWebView2Environment.CreateAsync(null,profile,options);
        string installed=null;
        try { installed=CoreWebView2Environment.GetAvailableBrowserVersionString(); }
        catch(WebView2RuntimeNotFoundException) {}
        bool local=String.IsNullOrEmpty(installed);
        if(!local && Environment.OSVersion.Version.Build>=22000){
            Version current,shipped;
            local=Version.TryParse(installed.Split(' ')[0],out current)
                && Version.TryParse(FileVersionInfo.GetVersionInfo(binary).ProductVersion,out shipped)
                && shipped>=current;
        }
        try { return await CoreWebView2Environment.CreateAsync(local?bundled:null,profile,options); }
        catch(Exception){
            if(local && String.IsNullOrEmpty(installed))throw;
        }
        return await CoreWebView2Environment.CreateAsync(local?null:bundled,profile,options);
    }
    async Task Initialize() {
        try {
            var flags="--disable-background-networking --disable-component-update --disable-sync --disable-translate --no-first-run";
#if QA
            flags+=" --mute-audio --proxy-server=127.0.0.1:9 --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";
#endif
            var opt=new CoreWebView2EnvironmentOptions();
            opt.AdditionalBrowserArguments=flags;
            var env=await Browser(opt);
            await view.EnsureCoreWebView2Async(env);
            core=view.CoreWebView2;
            var st=core.Settings;
            st.AreDefaultContextMenusEnabled=false;st.AreDevToolsEnabled=qa;
            st.IsStatusBarEnabled=false;st.IsZoomControlEnabled=false;
            st.AreBrowserAcceleratorKeysEnabled=false; st.IsPinchZoomEnabled=false;
            st.IsBuiltInErrorPageEnabled=false;
            core.SetVirtualHostNameToFolderMapping(Host,Path.Combine(Root,"web"),CoreWebView2HostResourceAccessKind.DenyCors);
            core.SetVirtualHostNameToFolderMapping(LibraryHost,library,CoreWebView2HostResourceAccessKind.Allow);
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
            core.WebResourceRequested+=delegate(object sender,CoreWebView2WebResourceRequestedEventArgs args){
                Uri u;
                if(!Uri.TryCreate(args.Request.Uri,UriKind.Absolute,out u) ||
                    (u.Scheme!="data" && u.Scheme!="blob" && (u.Scheme!="https" || (u.Host!=Host && u.Host!=LibraryHost)))){
                    args.Response=env.CreateWebResourceResponse(null,403,"Local assets only","Content-Length: 0");
                }
            };
#if QA
            if(File.Exists(Path.Combine(shots,"offline.flag"))){
                await core.CallDevToolsProtocolMethodAsync("Network.enable","{}");
                await core.CallDevToolsProtocolMethodAsync("Network.emulateNetworkConditions","{\"offline\":true,\"latency\":0,\"downloadThroughput\":0,\"uploadThroughput\":0}");
            }
#endif
            core.NavigationStarting+=(s,e)=>{Uri u; if(!Uri.TryCreate(e.Uri,UriKind.Absolute,out u)||u.Scheme!="https"||u.Host!=Host||u.AbsolutePath!="/index.html")e.Cancel=true;};
            core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
            core.PermissionRequested+=(s,e)=>{
                if(e.PermissionKind!=CoreWebView2PermissionKind.Microphone||!e.Uri.StartsWith("https://"+Host+"/")||qa)
                    e.State=CoreWebView2PermissionState.Deny;
                else if(File.Exists(Path.Combine(home,"microphone.allowed")))e.State=CoreWebView2PermissionState.Allow;
                else{
                    var ok=MessageBox.Show(this,"允许弦境使用麦克风听弹和调音吗？\r\n仅在这些功能开启时分析，声音不保存、不上传。","麦克风权限",MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes;
                    e.State=ok?CoreWebView2PermissionState.Allow:CoreWebView2PermissionState.Deny;
                    if(ok)File.WriteAllText(Path.Combine(home,"microphone.allowed"),"1");
                }
            };
            core.WebMessageReceived+=OnMessage;
            core.ProcessFailed+=(s,e)=>Log(e.ProcessFailedKind.ToString());
            core.Navigate("https://"+Host+"/index.html"+(qa?"?qa=1":""));
#if QA
            var timer=new Timer{Interval=File.Exists(Path.Combine(shots,"record.flag"))?7200000:150000};
            timer.Tick+=delegate{Log("TIMEOUT");closing=true;Close();};timer.Start();
            core.NavigationCompleted+=async delegate{
                view.ZoomFactor=File.Exists(Path.Combine(shots,"record.flag")) ? 0.6875 :
                    File.Exists(Path.Combine(shots,"wide.flag")) ? 0.5 : 1.0;
                await Task.Delay(450);
                if(File.Exists(Path.Combine(shots,"test.js")))
                    await core.ExecuteScriptAsync(File.ReadAllText(Path.Combine(shots,"test.js"),Utf8));
            };
#endif
        }catch(Exception e){
            Log(e.ToString());
            Environment.ExitCode=2;
            if(!qa)MessageBox.Show("练习室未能打开。请将完整 ZIP 解压到本机的较短路径，确认 FretFlow 文件夹内容完整，或修复系统 WebView2 运行时。\r\n"+e.Message,"弦境");
            closing=true;Close();
        }
    }
    static string S(Dictionary<string,object> d,string key) {
        object v; return d.TryGetValue(key,out v)&&v!=null?v.ToString():"";
    }
    static double D(Dictionary<string,object> d,string key) {
        object value;
        if(!d.TryGetValue(key,out value)||value==null)return 0;
        double r;return double.TryParse(Convert.ToString(value,CultureInfo.InvariantCulture),NumberStyles.Float,CultureInfo.InvariantCulture,out r)?Math.Max(0,Math.Min(r,864000)):0;
    }
    static string Id(){return Guid.NewGuid().ToString("N");}
    string Song(string id) {
        Guid g;
        if(!Guid.TryParseExact(id,"N",out g))throw new InvalidDataException("无效曲目编号");
        return Path.Combine(library,g.ToString("N"));
    }
    static string Quote(string s){return "\""+s.Replace("\"","")+"\"";}
    static string Safe(string name){
        foreach(char c in Path.GetInvalidFileNameChars())name=name.Replace(c,'_');
        name=name.Trim().Trim('.');
        return name.Length==0?"FretFlow":name.Substring(0,Math.Min(name.Length,80));
    }
    static void WriteAtomic(string path,string data) {
        string tmp=path+"."+Id()+".tmp";
        File.WriteAllText(tmp,data,Utf8);
        if(File.Exists(path))File.Replace(tmp,path,null);else File.Move(tmp,path);
    }
    void LoadScore(string id){
        var file=Path.Combine(Song(id),"score.json");
        if(!File.Exists(file)){Post(new{type="missing"});return;}
        Post(new{type="score",id=id,data=File.ReadAllText(file,Utf8)});
    }
    void ListSongs(bool archived=false) {
        var songs=new List<object>();
        string path=archived?Path.Combine(home,"Archived"):library;
        if(!Directory.Exists(path)){Post(new{type="library",songs=songs,archived=archived});return;}
        foreach(var dir in new DirectoryInfo(path).EnumerateDirectories().OrderByDescending(d=>d.LastWriteTimeUtc)){
            try{
                string meta=Path.Combine(dir.FullName,"meta.json");
                if(File.Exists(meta))songs.Add(json.DeserializeObject(File.ReadAllText(meta,Utf8)));
                else if(File.Exists(Path.Combine(dir.FullName,"score.json"))){
                    var d=json.Deserialize<Dictionary<string,object>>(File.ReadAllText(Path.Combine(dir.FullName,"score.json"),Utf8));
                    songs.Add(new{id=dir.Name,title=S(d,"title"),duration=D(d,"duration"),bpm=D(d,"bpm")});
                }
            } catch(Exception e){Log(e.Message);}
        }
        Post(new{type="library",songs=songs,archived=archived});
    }
    void Pick(string path) {
        if(task!=null){Error("已有一首歌在分析，请先等它完成或取消。");return;}
        if(path==null){
            using(var dialog=new OpenFileDialog{Title="选择歌曲、视频或弦境工程",Filter="音视频与弦境工程|*.mp3;*.mp4;*.m4a;*.m4v;*.wav;*.aac;*.flac;*.wma;*.webm;*.mov;*.mkv;*.avi;*.ogg;*.opus;*.aiff;*.ape;*.flv;*.fretflow|所有文件|*.*"}){
                if(dialog.ShowDialog(this)!=DialogResult.OK){Post(new{type="dismiss"});return;}
                path=dialog.FileName;
            }
        }
        if(!File.Exists(path)){Error("找不到所选文件。");return;}
        if(Path.GetExtension(path).ToLowerInvariant()==".fretflow"){ImportBundle(path);return;}
        picked=path;
        Post(new{type="picked",filename=Path.GetFileName(path)});
    }
    async Task Analyze(Dictionary<string,object> d) {
        if(task!=null||picked==null)return;
        string id=Id(),staging=Path.Combine(home,"Work",id);
        activeDir=staging;
        Directory.CreateDirectory(staging);
        string instrument=new[]{"guitar","piano","violin","ukulele","drums"}.Contains(S(d,"instrument"))?S(d,"instrument"):"guitar";
        string arg="-B -I -X utf8 "+Quote(Path.Combine(Root,"engine","analyze.py"))+" "+
          Quote(picked)+" "+Quote(staging)+" "+(S(d,"mode")=="direct"?"direct":"mix")+" "+
          D(d,"start").ToString(CultureInfo.InvariantCulture)+" "+D(d,"end").ToString(CultureInfo.InvariantCulture)+" "+instrument;
        cancelled=false;
        var start=new ProcessStartInfo(Path.Combine(Root,"runtime","python.exe"),arg){
            CreateNoWindow=true,UseShellExecute=false,WorkingDirectory=Root,
            RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=Utf8,StandardErrorEncoding=Utf8
        };
        string lastError=null,source=Path.GetFileName(picked);
        try{
            task=Process.Start(start);
            SetJob(task);
            analyzing=0;TrayTip();
            // Keep the window and the rest of the laptop responsive while separating.
            try{task.PriorityClass=ProcessPriorityClass.BelowNormal;}catch{}
            var stderr=task.StandardError.ReadToEndAsync();
            string line;
            while((line=await task.StandardOutput.ReadLineAsync())!=null){
                if(cancelled||closing||!line.StartsWith("{"))continue;
                var v=json.Deserialize<Dictionary<string,object>>(line);
                if(S(v,"progress")=="-1"){lastError=S(v,"detail");continue;}
                Post(new{type="progress",percent=D(v,"progress"),detail=S(v,"detail")});
                int pct=(int)Math.Min(100,D(v,"progress"));
                if(pct!=analyzing){analyzing=pct;TrayTip();}
            }
            var problem=await stderr;
            await Task.Run(()=>task.WaitForExit());
            if(!string.IsNullOrWhiteSpace(problem))Log(problem);
            if(closing)return;
            if(cancelled){Post(new{type="cancelled"});return;}
            if(task.ExitCode!=0||!File.Exists(Path.Combine(staging,"score.json"))){
                Error(lastError??"未能生成琴谱，请换一段清晰录音再试。");
                if(Background)Balloon("扒谱没有完成",source+"："+(lastError??"未能生成琴谱，请换一段清晰录音再试。"),null);
                return;
            }
            Directory.Move(staging,Song(id));
            picked=null;
            LoadScore(id);
            if(Background)Balloon("扒谱完成",source+" 的琴谱已经生成，单击这里回到弦境。",null);
        }finally{
            analyzing=-1;TrayTip();
            StopWorker(); if(task!=null)task.Dispose(); task=null;
            Cleanup(staging); activeDir=null;
        }
    }
    void Cleanup(string staging){
        // Only our private staging area, never user input or library entries.
        var info=new DirectoryInfo(staging);Guid key;
        if(info.Parent.FullName!=Path.GetFullPath(Path.Combine(home,"Work"))||!Guid.TryParseExact(info.Name,"N",out key))return;
        try{
            if(info.Exists){
                foreach(var f in info.GetFiles())f.Delete();
                info.Delete(false);
            }
        }catch(IOException e){Log(e.Message);}
    }
    void ImportBundle(string path){
        string id=Id(),dir=Path.Combine(home,"Work",id);
        Directory.CreateDirectory(dir);
        try {
            using(var zip=ZipFile.OpenRead(path)){
                foreach(var name in Assets) {
                    var entry=zip.GetEntry(name); if(entry==null)continue;
                    if(entry.Length>(name=="score.json"?16777216:134217728))throw new InvalidDataException("工程内的文件过大。");
                    entry.ExtractToFile(Path.Combine(dir,name));
                }
            }
            var score=json.Deserialize<Dictionary<string,object>>(File.ReadAllText(Path.Combine(dir,"score.json"),Utf8));
            if(D(score,"version")!=1||D(score,"duration")<=0||D(score,"duration")>1201||D(score,"bpm")<20||D(score,"bpm")>360||
                !score.ContainsKey("notes")||!score.ContainsKey("segments")||!score.ContainsKey("chords"))throw new InvalidDataException("无法识别此版本的弦境工程。");
            Directory.Move(dir,Song(id));LoadScore(id);
        }finally{Cleanup(dir);}
    }
    async Task Export(Dictionary<string,object> d){
        string kind=S(d,"format"),id=S(d,"id");
        var choices=new Dictionary<string,string>{{"fretflow","弦境工程"},{"txt","乐谱文本"},{"mid","MIDI 音符"},{"musicxml","MusicXML 乐谱"},{"pdf","PDF 乐谱"},{"guitar","分轨"},{"backing","伴奏"},{"original","原声"}};
        if(!choices.ContainsKey(kind))return;
        bool audio=new[]{"guitar","backing","original"}.Contains(kind);
        string ext=audio?"mp3":kind;
        using(var save=new SaveFileDialog{Title="导出"+choices[kind],Filter=choices[kind]+"|*."+ext,DefaultExt=ext,
            FileName=Safe(S(d,"title"))+(audio?" - "+choices[kind]:"")+"."+ext}){
            string path;
#if QA
            path=Path.Combine(shots,save.FileName);
#else
            if(save.ShowDialog(this)!=DialogResult.OK){Post(new{type="exported",ok=false});return;}
            path=save.FileName;
#endif
            string file=path+"."+Id()+".tmp";
            try {
                if(kind=="fretflow"){
                    using(var archive=ZipFile.Open(file,ZipArchiveMode.Create)){
                        var score=archive.CreateEntry("score.json");
                        using(var sw=new StreamWriter(score.Open(),Utf8))sw.Write(S(d,"content"));
                        if(id!="demo"){
                            foreach(string name in Assets.Skip(1)){
                                string from=Path.Combine(Song(id),name);
                                if(File.Exists(from))archive.CreateEntryFromFile(from,name,CompressionLevel.NoCompression);
                            }
                        }
                    }
                } else if(kind=="mid")File.WriteAllBytes(file,Convert.FromBase64String(S(d,"content")));
                else if(audio)File.Copy(Path.Combine(Song(id),kind+".mp3"),file);
                else if(kind=="pdf"){
                    var ps=core.Environment.CreatePrintSettings();
                    ps.ShouldPrintBackgrounds=true;ps.ShouldPrintHeaderAndFooter=false;
                    ps.MarginBottom=ps.MarginLeft=ps.MarginTop=ps.MarginRight=0;
                    ps.PageWidth=8.2677;ps.PageHeight=11.6929;
                    if(!await core.PrintToPdfAsync(file,ps))throw new IOException("PDF 未生成。");
                }else File.WriteAllText(file,S(d,"content"),new UTF8Encoding(kind=="txt"));
                if(File.Exists(path))File.Replace(file,path,null);else File.Move(file,path);
                Post(new{type="exported",ok=true,filename=Path.GetFileName(path)});
            }finally{if(File.Exists(file))File.Delete(file);}
        }
    }
    Updater.Plan updatePlan;
    bool updating;
    async Task UpdateCheck(bool quiet){
        if(updating)return;
        updating=true;
        try{
            var state=await Updater.Check(p=>updatePlan=p);
            Post(new{type="update",quiet=quiet,info=state});
        }catch(Exception e){
            Post(new{type="update",quiet=quiet,info=new{state="error",message=Plain(e)}});
        }finally{updating=false;}
    }
    async Task UpdateDownload(){
        if(updating||updatePlan==null)return;
        updating=true;
        int sent=-1;
        try{
            await Updater.Download(updatePlan,home,p=>{if(p/2!=sent/2){sent=p;Post(new{type="update",info=new{state="progress",percent=p}});}});
            Post(new{type="update",info=new{state="ready",version=updatePlan.Version}});
            updateReady=updatePlan.Version;
            if(Background)Balloon("弦境 "+updateReady+" 已下载","单击这里重启并更新，大约几秒钟。不急的话，退出弦境时会自动换上新版本。","restart");
        }catch(Exception e){
            Post(new{type="update",info=new{state="error",message=Plain(e)}});
        }finally{updating=false;}
    }
    static string Plain(Exception e){
        if(e is HttpRequestException||e is TaskCanceledException||e is WebException)return "无法连接 GitHub，请检查网络后重试。";
        return e.Message;
    }
    string AiFile{get{return Path.Combine(home,"ai.dat");}}
    System.Threading.CancellationTokenSource aiCancel;
    Dictionary<string,object> AiConfig(){
        try{
            if(!File.Exists(AiFile))return null;
            var plain=ProtectedData.Unprotect(File.ReadAllBytes(AiFile),Utf8.GetBytes("FretFlow AI"),DataProtectionScope.CurrentUser);
            return json.Deserialize<Dictionary<string,object>>(Utf8.GetString(plain));
        }catch(Exception e){Log("ai config: "+e.Message);return null;}
    }
    static bool AllowedEndpoint(string url){
        Uri u;
        if(!Uri.TryCreate(url,UriKind.Absolute,out u))return false;
        if(u.Scheme==Uri.UriSchemeHttps)return true;
        return u.Scheme==Uri.UriSchemeHttp&&(u.Host=="localhost"||u.Host=="127.0.0.1");
    }
    void AiStatus(){
        var c=AiConfig();
        Post(new{type="aiStatus",configured=c!=null&&S(c,"key")!="",url=c==null?"":S(c,"url"),model=c==null?"":S(c,"model")});
    }
    void AiSave(string url,string model,string key){
        url=url.Trim().TrimEnd('/');model=model.Trim();key=key.Trim();
        if(!AllowedEndpoint(url)||model.Length==0||model.Length>120||url.Length>300||key.Length>400){Error("AI 设置无效，请检查接口地址与模型名。");return;}
        var old=AiConfig();
        if(key.Length==0&&old!=null)key=S(old,"key");
        if(key.Length==0){Error("请填写 API 密钥。");return;}
        var data=Utf8.GetBytes(json.Serialize(new{url=url,model=model,key=key}));
        File.WriteAllBytes(AiFile,ProtectedData.Protect(data,Utf8.GetBytes("FretFlow AI"),DataProtectionScope.CurrentUser));
    }
    async Task AiAsk(Dictionary<string,object> d){
        object job=d.ContainsKey("job")?d["job"]:0;
        var c=AiConfig();
        if(c==null||S(c,"key")==""){Post(new{type="aiReply",job=job,ok=false,message="尚未配置 AI 密钥。"});return;}
        string url=S(c,"url");
        if(!AllowedEndpoint(url)){Post(new{type="aiReply",job=job,ok=false,message="接口地址无效。"});return;}
        string messages=S(d,"messages");
        if(messages.Length>400000){Post(new{type="aiReply",job=job,ok=false,message="这首曲子太长，请先截取一段再校对。"});return;}
        if(aiCancel!=null)aiCancel.Cancel();
        aiCancel=new System.Threading.CancellationTokenSource(TimeSpan.FromSeconds(150));
        var token=aiCancel.Token;
        try{
            ServicePointManager.SecurityProtocol|=SecurityProtocolType.Tls12;
            Uri target=new Uri(url);
            // Local models (Ollama, LM Studio) must not go through a system proxy.
            var handler=new HttpClientHandler{UseProxy=target.Host!="localhost"&&target.Host!="127.0.0.1"};
            using(var http=new HttpClient(handler){Timeout=TimeSpan.FromSeconds(150)}){
                var body="{\"model\":"+json.Serialize(S(c,"model"))+",\"temperature\":0.2,\"messages\":"+messages+"}";
                var req=new HttpRequestMessage(HttpMethod.Post,url+"/chat/completions");
                req.Headers.TryAddWithoutValidation("Authorization","Bearer "+S(c,"key"));
                req.Content=new StringContent(body,Utf8,"application/json");
                var res=await http.SendAsync(req,token);
                var text=await res.Content.ReadAsStringAsync();
                if(!res.IsSuccessStatusCode){
                    Log("ai http "+(int)res.StatusCode);
                    Post(new{type="aiReply",job=job,ok=false,message="接口返回 "+(int)res.StatusCode+(text.Length>0?"："+text.Substring(0,Math.Min(160,text.Length)):"")});return;
                }
                var reply=json.Deserialize<Dictionary<string,object>>(text);
                string content="";
                try{
                    var choice=((System.Collections.ArrayList)reply["choices"])[0] as Dictionary<string,object>;
                    content=S((Dictionary<string,object>)choice["message"],"content");
                }catch{}
                Post(new{type="aiReply",job=job,ok=content.Length>0,text=content,message=content.Length>0?"":"接口没有返回内容。"});
            }
        }catch(OperationCanceledException){
            Post(new{type="aiReply",job=job,ok=false,message="已取消或超时。"});
        }catch(Exception e){
            Log("ai: "+e.GetType().Name);
            Post(new{type="aiReply",job=job,ok=false,message="无法连接接口："+e.Message});
        }
    }
    async void OnMessage(object sender,CoreWebView2WebMessageReceivedEventArgs e) {
        if(closing||!e.Source.StartsWith("https://"+Host+"/index.html"))return;
        try {
            var d=json.Deserialize<Dictionary<string,object>>(e.TryGetWebMessageAsString());
            var id=S(d,"id");
            switch(S(d,"type")) {
                case "ready":
                    started=true;OnResize(EventArgs.Empty);
                    Post(new{type="version",local=Updater.LocalVersion().ToString()});
                    {var notice=Updater.TakeNotice(home);if(notice!=null)Post(notice);}
                    {
                        // A file to open: from the command line, or handed over by a
                        // second start while this window was still loading.
                        string handed=null;
                        if(!qa&&argv.Length>0&&File.Exists(argv[0]))Pick(argv[0]);
                        else if(!qa&&(handed=Inbox.Take(home))!=null)Pick(handed);
                        else if((!qa||File.Exists(Path.Combine(shots,"resume.flag")))&&id!=""&&id!="demo")LoadScore(id);
                        else Post(new{type="missing"});
                    }
                    break;
                case "status":SetStatus(S(d,"title"),S(d,"playing")=="True");break;
                case "shortcut":MakeShortcuts();break;
#if QA
                // Never reposition a capture window onto the active desktop.
                case "minimize":case "maximize":case "drag":case "resize":case "full":case "close":case "tray":break;
#else
                case "minimize":WindowState=FormWindowState.Minimized;break;
                case "maximize":if(fullscreen)ToggleFull();else WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;break;
                case "drag":if(!fullscreen){ReleaseCapture();SendMessage(Handle,0xA1,(IntPtr)2,CursorParam());}break;
                case "resize":{
                    // The page's top edge strip: HTTOP, HTTOPLEFT, HTTOPRIGHT.
                    int hit=(int)D(d,"edge");
                    if(Framed&&!fullscreen&&WindowState==FormWindowState.Normal&&(hit==12||hit==13||hit==14)){ReleaseCapture();SendMessage(Handle,0xA1,(IntPtr)hit,CursorParam());}
                    break;
                }
                case "full":ToggleFull();break;
                case "close":RequestClose(false);break;
#endif
                case "quit":
                    if(closeTimer!=null)closeTimer.Stop();
                    if(S(d,"remember")=="True"){win.Close="quit";SavePrefs();}
                    closing=true;Close();break;
#if !QA
                case "tray":
                    if(closeTimer!=null)closeTimer.Stop();
                    if(S(d,"remember")=="True"){win.Close="tray";SavePrefs();}
                    HideToTray();break;
#endif
                case "stay":if(closeTimer!=null)closeTimer.Stop();break;
                case "pick":
#if QA
                    if(File.Exists(Path.Combine(shots,"pick.txt")))Pick(File.ReadAllText(Path.Combine(shots,"pick.txt"),Utf8).Trim());
                    else Post(new{type="dismiss"});
#else
                    Pick(null);
#endif
                    break;
                case "drop":
                    var f=e.AdditionalObjects.OfType<CoreWebView2File>().FirstOrDefault();
                    if(f!=null)Pick(f.Path);else Error("请拖入本机的音频或视频文件。");
                    break;
                case "analyze":await Analyze(d);break;
                case "cancel":cancelled=true;StopWorker();break;
                case "library":ListSongs(S(d,"view")=="archive");break;
                case "restore":{
                    string dst=Song(id), old=Path.Combine(home,"Archived",Path.GetFileName(dst));
                    if(Directory.Exists(old)&&!Directory.Exists(dst)) Directory.Move(old,dst);
                    ListSongs();break;
                }
                case "open":LoadScore(id);break;
                case "save":
                    if(id!="demo"&&Directory.Exists(Song(id))){
                        WriteAtomic(Path.Combine(Song(id),"score.json"),S(d,"content"));
                        WriteAtomic(Path.Combine(Song(id),"meta.json"),json.Serialize(new{id=id,title=S(d,"title"),
                            bpm=D(d,"bpm"),duration=D(d,"duration"),instrument=S(d,"instrument"),saved=DateTime.Now.ToString("yyyy.MM.dd HH:mm")}));
                    }
                    Post(new{type="saved",id=id});break;
                case "archive":
                    var bin=Path.Combine(home,"Archived"); Directory.CreateDirectory(bin);
                    Directory.Move(Song(id),Path.Combine(bin,id)); ListSongs();break;
                case "export":await Export(d);break;
                case "log":Log(S(d,"message"));break;
                case "aiStatus":AiStatus();break;
                case "updateCheck":await UpdateCheck(S(d,"quiet")=="True");break;
                case "updateDownload":await UpdateDownload();break;
                case "updateRestart":
                    if(task!=null){Error("正在扒谱，请等分析完成后再重启更新。");break;}
                    Updater.RestartRequested=true;closing=true;Close();break;
                case "openRelease":
                    var page=S(d,"url");
                    if(page.StartsWith(Updater.Page))Process.Start(new ProcessStartInfo(page){UseShellExecute=true});
                    break;
                case "aiSave":AiSave(S(d,"url"),S(d,"model"),S(d,"key"));AiStatus();break;
                case "aiClear":try{File.Delete(AiFile);}catch{}AiStatus();break;
                case "aiCancel":if(aiCancel!=null)aiCancel.Cancel();break;
                case "aiAsk":await AiAsk(d);break;
#if QA
                case "qaPick":Pick(S(d,"path"));break;
                case "qaSize":ClientSize=new Size((int)D(d,"width"),(int)D(d,"height"));break;
                case "shot":
                    bool jpg=S(d,"format")=="jpg";
                    using(var stream=File.Create(Path.Combine(shots,Safe(S(d,"name"))+(jpg?".jpg":".png")))){
                        await core.CapturePreviewAsync(jpg?CoreWebView2CapturePreviewImageFormat.Jpeg:CoreWebView2CapturePreviewImageFormat.Png,stream);
                    }
                    Post(new{type="captured",name=S(d,"name")});break;
                case "qaResult":
                    File.WriteAllText(Path.Combine(shots,"result.json"),S(d,"content"),Utf8);break;
#endif
            }
        } catch(Exception ex){Log(ex.ToString());Error("操作失败 · "+ex.Message);}
    }
}

public sealed class WindowPrefs {
    public int X{get;set;} public int Y{get;set;} public int W{get;set;} public int H{get;set;}
    public bool Max{get;set;}
    // What the × button does: ask, tray or quit.
    public string Close{get;set;}
    // The "still running in the tray" balloon was shown once.
    public bool Tip{get;set;}
    public WindowPrefs(){Close="ask";}
}
