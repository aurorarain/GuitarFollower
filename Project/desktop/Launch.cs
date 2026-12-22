using System;
using System.Diagnostics;
using System.Linq;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

// Keep a single visible desktop executable. Its working directory may be anywhere.
static class Launch {
    internal static readonly string Assets=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"FretFlow");
#pragma warning disable 169
    static System.Threading.Mutex single;
#pragma warning restore 169
    [System.Runtime.InteropServices.DllImport("user32.dll",CharSet=System.Runtime.InteropServices.CharSet.Unicode)] static extern int RegisterWindowMessage(string name);
    // Posted by a second start to bring the running window back.
    internal static readonly int ShowMessage=RegisterWindowMessage("FretFlow.Studio.Show");
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int pid);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool PostMessage(IntPtr h,int msg,IntPtr w,IntPtr l);

    static Assembly ResolveComponent(object sender,ResolveEventArgs args) {
        string name=new AssemblyName(args.Name).Name;
        if(name!="Microsoft.Web.WebView2.Core"&&name!="Microsoft.Web.WebView2.WinForms")return null;
        return Assembly.LoadFrom(Path.Combine(Assets,name+".dll"));
    }

    [STAThread] public static int Main(string[] args) {
        try {
            // "--wait <pid>": a restart after an update waits for the old window to close.
            if(args.Length>=2&&args[0]=="--wait"){
                int pid;
                if(int.TryParse(args[1],out pid))try{Process.GetProcessById(pid).WaitForExit(20000);}catch{}
                args=args.Skip(2).ToArray();
            }
#if !QA
            // One window at a time: a second start brings the running one back,
            // including from the tray, instead of opening the library twice.
            bool owned;
            single=new System.Threading.Mutex(true,"Local\\FretFlow.Studio",out owned);
            if(!owned){try{owned=single.WaitOne(0);}catch(System.Threading.AbandonedMutexException){owned=true;}}
            if(!owned){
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
            if(Updater.RestartRequested)
                Process.Start(new ProcessStartInfo(Application.ExecutablePath,"--wait "+Process.GetCurrentProcess().Id){UseShellExecute=false});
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
}
