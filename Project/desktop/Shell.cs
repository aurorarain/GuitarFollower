using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;

// Small Windows shell helpers for the desktop window: the hand-off of a file
// opened while FretFlow is already running, Start menu and desktop shortcuts,
// and the play controls under the taskbar thumbnail.
static class Inbox {
    static string Dir(string home){return Path.Combine(home,"Inbox");}
    // A second start leaves the file it was asked to open here, then wakes the running window.
    internal static void Put(string home,string file){
        try{
            var full=Path.GetFullPath(file);
            if(!File.Exists(full))return;
            var dir=Dir(home);Directory.CreateDirectory(dir);
            var name=DateTime.UtcNow.Ticks.ToString("D19")+"-"+Guid.NewGuid().ToString("N").Substring(0,8);
            File.WriteAllText(Path.Combine(dir,name+".tmp"),full,new UTF8Encoding(false));
            File.Move(Path.Combine(dir,name+".tmp"),Path.Combine(dir,name+".txt"));
        }catch{}
    }
    // The newest file handed over in the last two minutes; older or extra ones are dropped.
    internal static string Take(string home){
        string pick=null;
        try{
            var dir=Dir(home);
            if(!Directory.Exists(dir))return null;
            foreach(var f in new DirectoryInfo(dir).GetFiles().OrderByDescending(f=>f.Name)){
                try{
                    if(pick==null&&f.Extension==".txt"&&DateTime.UtcNow-f.LastWriteTimeUtc<TimeSpan.FromMinutes(2)){
                        var path=File.ReadAllText(f.FullName,Encoding.UTF8).Trim();
                        if(path.Length<1024&&File.Exists(path))pick=path;
                    }
                    if(f.Extension==".txt"||DateTime.UtcNow-f.LastWriteTimeUtc>TimeSpan.FromMinutes(2))f.Delete();
                }catch{}
            }
        }catch{}
        return pick;
    }
}

static class Shortcuts {
    internal const string Name="弦境 FretFlow.lnk";
    // Writes a .lnk through the Windows Script Host shell object, no installer needed.
    internal static void Create(string lnk,string target){
        var type=Type.GetTypeFromProgID("WScript.Shell");
        object shell=Activator.CreateInstance(type),link=null;
        try{
            Directory.CreateDirectory(Path.GetDirectoryName(lnk));
            link=type.InvokeMember("CreateShortcut",BindingFlags.InvokeMethod,null,shell,new object[]{lnk});
            var t=link.GetType();
            t.InvokeMember("TargetPath",BindingFlags.SetProperty,null,link,new object[]{target});
            t.InvokeMember("WorkingDirectory",BindingFlags.SetProperty,null,link,new object[]{Path.GetDirectoryName(target)});
            t.InvokeMember("IconLocation",BindingFlags.SetProperty,null,link,new object[]{target+",0"});
            t.InvokeMember("Description",BindingFlags.SetProperty,null,link,new object[]{"弦境 FretFlow · 扒谱跟练"});
            t.InvokeMember("Save",BindingFlags.InvokeMethod,null,link,null);
        }finally{
            if(link!=null)Marshal.FinalReleaseComObject(link);
            Marshal.FinalReleaseComObject(shell);
        }
    }
    internal static string[] Places(){
        return new[]{
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),Name),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),Name)
        };
    }
}

// ITaskbarList3: only the members used here are called, but the vtable order must be complete.
[ComImport,Guid("ea1afb91-9e28-4b86-90e9-9e9f8a5eefaf"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ITaskbarList3 {
    void HrInit();
    void AddTab(IntPtr hwnd);
    void DeleteTab(IntPtr hwnd);
    void ActivateTab(IntPtr hwnd);
    void SetActiveAlt(IntPtr hwnd);
    void MarkFullscreenWindow(IntPtr hwnd,[MarshalAs(UnmanagedType.Bool)] bool full);
    void SetProgressValue(IntPtr hwnd,ulong done,ulong total);
    void SetProgressState(IntPtr hwnd,int flags);
    void RegisterTab(IntPtr tab,IntPtr mdi);
    void UnregisterTab(IntPtr tab);
    void SetTabOrder(IntPtr tab,IntPtr before);
    void SetTabActive(IntPtr tab,IntPtr mdi,uint reserved);
    [PreserveSig] int ThumbBarAddButtons(IntPtr hwnd,uint count,[MarshalAs(UnmanagedType.LPArray)] ThumbButton[] buttons);
    [PreserveSig] int ThumbBarUpdateButtons(IntPtr hwnd,uint count,[MarshalAs(UnmanagedType.LPArray)] ThumbButton[] buttons);
    void ThumbBarSetImageList(IntPtr hwnd,IntPtr images);
    void SetOverlayIcon(IntPtr hwnd,IntPtr icon,[MarshalAs(UnmanagedType.LPWStr)] string description);
    void SetThumbnailTooltip(IntPtr hwnd,[MarshalAs(UnmanagedType.LPWStr)] string tip);
    void SetThumbnailClip(IntPtr hwnd,IntPtr clip);
}
[ComImport,Guid("56FDF344-FD6D-11d0-958A-006097C9A090"),ClassInterface(ClassInterfaceType.None)]
class TaskbarList {}
[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
struct ThumbButton {
    public uint Mask,Id,Bitmap;public IntPtr Icon;
    [MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)] public string Tip;
    public uint Flags;
}

// Previous phrase, play or pause, next phrase under the taskbar thumbnail.
sealed class ThumbBar : IDisposable {
    internal const int Prev=1,Play=2,Next=3,Clicked=0x1800;
    readonly ITaskbarList3 bar;
    readonly IntPtr[] icons=new IntPtr[4];   // prev, play, pause, next
    bool playing;
    [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr icon);
    internal ThumbBar(int size){
        bar=(ITaskbarList3)new TaskbarList();
        bar.HrInit();
        for(int i=0;i<4;i++)icons[i]=Draw(size,i);
    }
    ThumbButton Button(int id){
        var icon=id==Prev?icons[0]:id==Next?icons[3]:playing?icons[2]:icons[1];
        var tip=id==Prev?"上一句":id==Next?"下一句":playing?"暂停":"播放";
        return new ThumbButton{Mask=2|4|8,Id=(uint)id,Icon=icon,Tip=tip,Flags=0};
    }
    ThumbButton[] All(){return new[]{Button(Prev),Button(Play),Button(Next)};}
    // Called each time Explorer creates the taskbar button (also after showing from the tray).
    internal void Attach(IntPtr hwnd){
        var b=All();
        if(bar.ThumbBarAddButtons(hwnd,(uint)b.Length,b)!=0)bar.ThumbBarUpdateButtons(hwnd,(uint)b.Length,b);
    }
    internal void SetPlaying(IntPtr hwnd,bool on){
        if(on==playing)return;
        playing=on;
        bar.ThumbBarUpdateButtons(hwnd,1,new[]{Button(Play)});
    }
    // White glyphs on a transparent square, drawn at the window's DPI.
    static IntPtr Draw(int s,int kind){
        using(var bmp=new Bitmap(s,s,System.Drawing.Imaging.PixelFormat.Format32bppArgb))
        using(var g=Graphics.FromImage(bmp))
        using(var white=new SolidBrush(Color.White)){
            g.SmoothingMode=SmoothingMode.AntiAlias;g.Clear(Color.Transparent);
            float u=s/16f;
            Func<float,float,PointF> P=(x,y)=>new PointF(x*u,y*u);
            switch(kind){
                case 0:g.FillRectangle(white,2.5f*u,3*u,2*u,10*u);g.FillPolygon(white,new[]{P(13.5f,3),P(13.5f,13),P(5.5f,8)});break;
                case 1:g.FillPolygon(white,new[]{P(4,2.5f),P(4,13.5f),P(13.5f,8)});break;
                case 2:g.FillRectangle(white,3.5f*u,3*u,3*u,10*u);g.FillRectangle(white,9.5f*u,3*u,3*u,10*u);break;
                default:g.FillPolygon(white,new[]{P(2.5f,3),P(2.5f,13),P(10.5f,8)});g.FillRectangle(white,11.5f*u,3*u,2*u,10*u);break;
            }
            return bmp.GetHicon();
        }
    }
    public void Dispose(){
        foreach(var i in icons)if(i!=IntPtr.Zero)DestroyIcon(i);
        try{Marshal.FinalReleaseComObject(bar);}catch{}
    }
}
