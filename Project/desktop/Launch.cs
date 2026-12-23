using System;
using System.Diagnostics;
using System.Linq;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

// Keep a single visible desktop executable. Its working directory may be anywhere.
static class Launch {
    internal static readonly string Assets=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"FretFlow");
#pragma warning disable 169
    static Mutex single;
#pragma warning restore 169
    [System.Runtime.InteropServices.DllImport("user32.dll",CharSet=System.Runtime.InteropServices.CharSet.Unicode)] static extern int RegisterWindowMessage(string name);
    // Posted by a second start to bring the running window back and pick up a handed-over file.
    internal static readonly int ShowMessage=RegisterWindowMessage("FretFlow.Studio.Show");
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int pid);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool PostMessage(IntPtr h,int msg,IntPtr w,IntPtr l);
    const string StudioLock="Local\\FretFlow.Studio",UpdateLock="Local\\FretFlow.Update";

    static Assembly ResolveComponent(object sender,ResolveEventArgs args) {
        string name=new AssemblyName(args.Name).Name;
        if(name!="Microsoft.Web.WebView2.Core"&&name!="Microsoft.Web.WebView2.WinForms")return null;
        return Assembly.LoadFrom(Path.Combine(Assets,name+".dll"));
    }
    static bool Take(Mutex m,int ms){try{return m.WaitOne(ms);}catch(AbandonedMutexException){return true;}}
    static string Home(){return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"FretFlow");}

    [STAThread] public static int Main(string[] args) {
        try {
            // "--apply-update --wait <pid>": started by the last window on exit to
            // swap in a downloaded update once that window has gone, without any UI.
            bool applyOnly=args.Length>0&&args[0]=="--apply-update";
            if(applyOnly)args=args.Skip(1).ToArray();
            // "--wait <pid>": a restart after an update waits for the old window to close.
            if(args.Length>=2&&args[0]=="--wait"){
                int pid;
                if(int.TryParse(args[1],out pid))try{Process.GetProcessById(pid).WaitForExit(20000);}catch{}
                args=args.Skip(2).ToArray();
            }
#if !QA
            if(applyOnly)return ApplyAfterExit();
            // One window at a time: a second start brings the running one back,
            // including from the tray, instead of opening the library twice. A file
            // it was asked to open is handed over to the running window.
            // The update lock makes a start wait while an update is being applied.
            bool owned;
            using(var gate=new Mutex(false,UpdateLock)){
                bool gated=Take(gate,20000);
                try{
                    single=new Mutex(true,StudioLock,out owned);
                    if(!owned)owned=Take(single,0);
                }finally{if(gated)gate.ReleaseMutex();}
            }
            if(!owned){
                if(args.Length>0)Inbox.Put(Home(),args[0]);
                AllowSetForegroundWindow(-1);
                PostMessage((IntPtr)0xFFFF,ShowMessage,IntPtr.Zero,IntPtr.Zero);
                return 0;
            }
#endif
            Updater.Apply(Updater.Home(args));
#if !QA
            if(Updater.RestartRequested){
                // The launcher itself was replaced: start the new one.
                single.ReleaseMutex();single.Dispose();single=null;
                Process.Start(new ProcessStartInfo(Application.ExecutablePath,string.Join(" ",args.Select(a=>"\""+a.Replace("\"","")+"\""))){UseShellExecute=false});
                return 0;
            }
#endif
            Updater.RestartRequested=false;
            string[] required={
                "Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.WinForms.dll","WebView2Loader.dll",
                @"web\index.html",@"web\startup.js",@"web\assets\midnight.glb",@"engine\analyze.py",
                @"web\drums.js",@"web\kit.js",@"web\paw.js",@"web\assets\drums\36.mp3",
                @"models\notes.onnx",@"models\guitar.onnx",@"runtime\python.exe",@"bin\ffmpeg.exe"
            };
            foreach(var name in required){
                if(!File.Exists(Path.Combine(Assets,name)))
                    throw new FileNotFoundException("缺少 FretFlow\\"+name+"。\r\n请先把 ZIP 全部解压到本机，再打开文件夹中的「启动弦境.exe」。\r\n要在桌面启动，可以创建快捷方式。");
            }
            AppDomain.CurrentDomain.AssemblyResolve+=ResolveComponent;
            FretFlow.Run(args);
#if !QA
            if(single!=null){single.ReleaseMutex();single.Dispose();single=null;}
            string me=Process.GetCurrentProcess().Id.ToString();
            if(Updater.RestartRequested)
                Process.Start(new ProcessStartInfo(Application.ExecutablePath,"--wait "+me){UseShellExecute=false});
            // A downloaded update is not left waiting for the next start: people who
            // keep FretFlow in the tray rarely start it again. Not while Windows is
            // shutting down, where the helper could be cut off half way.
            else if(!FretFlow.SessionEnding&&Updater.Pending(Updater.Home(args)))
                Process.Start(new ProcessStartInfo(Application.ExecutablePath,"--apply-update --wait "+me){UseShellExecute=false});
#endif
            return Environment.ExitCode;
        } catch(Exception ex){
#if QA
            Console.Error.WriteLine(ex);
#else
            MessageBox.Show("未能启动弦境。\r\n"+ex.Message,"弦境 FretFlow",MessageBoxButtons.OK,MessageBoxIcon.Warning);
#endif
            return 1;
        }
    }
#if !QA
    // Holds the update lock, so a start in the meantime waits, and only applies
    // when no window is open (a window that started first has applied it already).
    static int ApplyAfterExit(){
        try{
            using(var gate=new Mutex(false,UpdateLock)){
                if(!Take(gate,0))return 0;
                try{
                    using(var studio=new Mutex(false,StudioLock)){
                        if(!Take(studio,0))return 0;
                        try{
                            // Let the browser processes of the closed window finish.
                            Thread.Sleep(1000);
                            Updater.Apply(Updater.Home(new string[0]),true);
                        }finally{studio.ReleaseMutex();}
                    }
                }finally{gate.ReleaseMutex();}
            }
        }catch{}
        return 0;
    }
#endif
}
