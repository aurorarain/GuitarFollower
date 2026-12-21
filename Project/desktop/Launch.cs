using System;
using System.Diagnostics;
using System.Linq;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

// Keep a single visible desktop executable. Its working directory may be anywhere.
static class Launch {
    internal static readonly string Assets=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"FretFlow");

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
            Updater.Apply(Updater.Home(args));
#if !QA
            if(Updater.RestartRequested){
                // The launcher itself was replaced: start the new one.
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
