using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

// In-app updates from GitHub Releases. Only checked when the user asks (or
// opts in to a check at start). A release carries FretFlow-update.json and
// FretFlow-update.zip with every file except the large, rarely changing core
// (runtime, WebView2, FFmpeg, separation model). Files are verified by SHA-256,
// staged under %LOCALAPPDATA%\FretFlow\Update and swapped in by the launcher
// right after the window closes (or on the next start), keeping the replaced files as a backup.
static class Updater {
    internal const string Api="https://api.github.com/repos/aurorarain/GuitarFollower/releases/latest";
    internal const string Page="https://github.com/aurorarain/GuitarFollower/releases";
    internal const string ManifestName="FretFlow-update.json",PackageName="FretFlow-update.zip";
    internal static readonly UTF8Encoding Utf8=new UTF8Encoding(false);
    internal static readonly string Root=AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
    internal static bool RestartRequested;
    static readonly JavaScriptSerializer Json=new JavaScriptSerializer{MaxJsonLength=33554432};
    static readonly string[] Core={"FretFlow/runtime/","FretFlow/WebView2/","FretFlow/bin/","FretFlow/models/guitar.onnx"};

    internal static string Home(string[] args){
#if QA
        if(args.Length>0)return Path.Combine(Path.GetFullPath(args[0]),"sandbox");
#endif
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"FretFlow");
    }
    static string Dir(string home){return Path.Combine(home,"Update");}
    static string S(Dictionary<string,object> d,string k){object v;return d!=null&&d.TryGetValue(k,out v)&&v!=null?v.ToString():"";}

    internal static Dictionary<string,object> Release(){
        try{
            var f=Path.Combine(Root,"FretFlow","release.json");
            if(File.Exists(f))return Json.Deserialize<Dictionary<string,object>>(File.ReadAllText(f,Utf8));
        }catch{}
        return new Dictionary<string,object>{{"version","2.0.0"},{"core",""}};
    }
    internal static Version LocalVersion(){Version v;return Version.TryParse(S(Release(),"version"),out v)?v:new Version(2,0,0);}

    // Relative release paths only, inside the portable folder, never the core.
    internal static bool Allowed(string rel){
        if(string.IsNullOrEmpty(rel)||rel.Length>260||rel.Contains("\\")||rel.Contains(":")||rel.StartsWith("/")||
           rel.Split('/').Any(p=>p.Length==0||p=="."||p==".."))return false;
        if(Core.Any(c=>c.EndsWith("/")?rel.StartsWith(c,StringComparison.OrdinalIgnoreCase):rel.Equals(c,StringComparison.OrdinalIgnoreCase)))return false;
        if(rel.StartsWith("FretFlow/",StringComparison.OrdinalIgnoreCase)&&rel.Count(c=>c=='/')==1&&rel.EndsWith(".dll",StringComparison.OrdinalIgnoreCase))return false;
        return rel.StartsWith("FretFlow/")||rel.StartsWith("练习素材/")||rel=="启动弦境.exe"||rel=="使用说明.txt";
    }
    internal static string Target(string rel){
        var full=Path.GetFullPath(Path.Combine(Root,rel.Replace('/','\\')));
        if(!full.StartsWith(Root+"\\",StringComparison.OrdinalIgnoreCase))throw new InvalidDataException("更新包路径无效。");
        return full;
    }
    internal static string Sha(string path){
        using(var s=File.OpenRead(path))using(var h=SHA256.Create())
            return BitConverter.ToString(h.ComputeHash(s)).Replace("-","").ToLowerInvariant();
    }

    // ---- check and download, called from the window ----
    internal sealed class Plan{
        public string Version,Notes,PackageUrl,PackageSha,Page;public long PackageSize;
        public Dictionary<string,string> Changed=new Dictionary<string,string>();
    }
    static HttpClient Client(int seconds){
        ServicePointManager.SecurityProtocol|=SecurityProtocolType.Tls12;
        var http=new HttpClient{Timeout=TimeSpan.FromSeconds(seconds)};
        http.DefaultRequestHeaders.UserAgent.ParseAdd("FretFlow/"+LocalVersion());
        http.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
        return http;
    }
    static string ApiUrl(){
#if QA
        var test=Environment.GetEnvironmentVariable("FRETFLOW_UPDATE_API");
        if(!string.IsNullOrEmpty(test))return test;
#endif
        return Api;
    }
    // Plain release download links, used when the API refuses. None in tests
    // that point at a mock API, so they never reach the real GitHub.
    static string DirectUrl(){
#if QA
        if(!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("FRETFLOW_UPDATE_API")))return null;
#endif
        return Page+"/latest/download/";
    }
    static void CheckUrl(string url){
        Uri u;
        if(!Uri.TryCreate(url,UriKind.Absolute,out u))throw new InvalidDataException("更新地址无效。");
#if QA
        if(u.Scheme==Uri.UriSchemeHttp&&u.Host=="127.0.0.1")return;
#endif
        if(u.Scheme!=Uri.UriSchemeHttps)throw new InvalidDataException("更新地址必须是 https。");
    }
    // Returns a state for the page: latest, none, full or available.
    internal static async Task<object> Check(Action<Plan> keep){
        using(var http=Client(30)){
            string manifestUrl,packageUrl,page=Page;
            Dictionary<string,object> release=null;
            string direct=DirectUrl();
            try{
                using(var res=await http.GetAsync(ApiUrl())){
                    if(res.IsSuccessStatusCode||direct==null){
                        res.EnsureSuccessStatusCode();
                        release=Json.Deserialize<Dictionary<string,object>>(await res.Content.ReadAsStringAsync());
                    }
                }
            }catch(HttpRequestException){if(direct==null)throw;}
            if(release!=null){
                page=S(release,"html_url");if(!page.StartsWith("https://github.com/"))page=Page;
                var assets=(release.ContainsKey("assets")?release["assets"] as System.Collections.ArrayList:null)??new System.Collections.ArrayList();
                Func<string,Dictionary<string,object>> asset=n=>assets.OfType<Dictionary<string,object>>().FirstOrDefault(a=>S(a,"name")==n);
                var m=asset(ManifestName);var p=asset(PackageName);
                if(m==null||p==null){
                    Version tag;Version.TryParse(S(release,"tag_name").TrimStart('v','V'),out tag);
                    Version have=LocalVersion();
                    return new{state=tag!=null&&tag>have?"full":"latest",local=have.ToString(),version=tag==null?"":tag.ToString(),page=page};
                }
                manifestUrl=S(m,"browser_download_url");packageUrl=S(p,"browser_download_url");
            }else{
                // The anonymous API allows 60 requests an hour per IP, which shared
                // proxies and campus networks use up. The release download links
                // have no such limit and always point at the latest release.
                manifestUrl=direct+ManifestName;packageUrl=direct+PackageName;
            }
            Version local=LocalVersion();
            CheckUrl(manifestUrl);CheckUrl(packageUrl);
            string text;
            using(var res=await http.GetAsync(manifestUrl)){
                res.EnsureSuccessStatusCode();
                text=await res.Content.ReadAsStringAsync();
            }
            if(text.Length>4000000)throw new InvalidDataException("更新清单过大。");
            var man=Json.Deserialize<Dictionary<string,object>>(text);
            Version remote;
            if(!Version.TryParse(S(man,"version"),out remote))throw new InvalidDataException("更新清单无效。");
            if(remote<=local)return new{state="latest",local=local.ToString(),version=remote.ToString(),page=page};
            if(S(man,"core")!=S(Release(),"core"))
                return new{state="full",local=local.ToString(),version=remote.ToString(),page=page,notes=S(man,"notes")};
            var pkg=man["package"] as Dictionary<string,object>;var files=man["files"] as Dictionary<string,object>;
            if(pkg==null||files==null||files.Count==0||files.Count>5000)throw new InvalidDataException("更新清单无效。");
            var plan=new Plan{Version=remote.ToString(),Notes=S(man,"notes"),PackageUrl=packageUrl,PackageSha=S(pkg,"sha256").ToLowerInvariant(),Page=page};
            long size;long.TryParse(S(pkg,"size"),out size);plan.PackageSize=size;
            if(plan.PackageSha.Length!=64||size<=0||size>1L<<31)throw new InvalidDataException("更新清单无效。");
            await Task.Run(()=>{
                foreach(var f in files){
                    string sha=(f.Value??"").ToString().ToLowerInvariant();
                    if(!Allowed(f.Key)||sha.Length!=64)throw new InvalidDataException("更新清单含有不允许的文件："+f.Key);
                    var target=Target(f.Key);
                    if(!File.Exists(target)||Sha(target)!=sha)plan.Changed[f.Key]=sha;
                }
            });
            keep(plan);
            return new{state="available",local=local.ToString(),version=plan.Version,notes=plan.Notes,size=size,changed=plan.Changed.Count,page=page};
        }
    }
    internal static async Task Download(Plan plan,string home,Action<int> progress){
        // The portable folder must be writable before anything is fetched.
        var probe=Path.Combine(Root,".fretflow-write-test");
        try{File.WriteAllText(probe,"1");File.Delete(probe);}
        catch{throw new UnauthorizedAccessException("程序所在文件夹不可写入。请把弦境放到可写的位置，或到发布页下载完整版。");}
        string dir=Dir(home),zip=Path.Combine(dir,"download.zip"),staged=Path.Combine(dir,"staged");
        Directory.CreateDirectory(dir);
        if(Directory.Exists(staged))Directory.Delete(staged,true);
        File.Delete(Path.Combine(dir,"pending.json"));
        using(var http=Client(900))
        using(var res=await http.GetAsync(plan.PackageUrl,HttpCompletionOption.ResponseHeadersRead)){
            res.EnsureSuccessStatusCode();
            using(var src=await res.Content.ReadAsStreamAsync())using(var dst=File.Create(zip)){
                var buf=new byte[81920];long got=0;int n,last=-1;
                while((n=await src.ReadAsync(buf,0,buf.Length))>0){
                    got+=n;if(got>plan.PackageSize)throw new InvalidDataException("更新包大小不符。");
                    await dst.WriteAsync(buf,0,n);
                    int pct=(int)(got*100/plan.PackageSize);if(pct!=last){last=pct;progress(pct);}
                }
                if(got!=plan.PackageSize)throw new InvalidDataException("更新包下载不完整，请重试。");
            }
        }
        try{
            if(Sha(zip)!=plan.PackageSha)throw new InvalidDataException("更新包校验失败，已放弃本次更新。");
            await Task.Run(()=>{
                using(var archive=ZipFile.OpenRead(zip)){
                    foreach(var f in plan.Changed){
                        var entry=archive.GetEntry(f.Key);
                        if(entry==null||entry.Length>536870912)throw new InvalidDataException("更新包缺少文件："+f.Key);
                        var dest=Path.Combine(staged,f.Key.Replace('/','\\'));
                        Directory.CreateDirectory(Path.GetDirectoryName(dest));
                        entry.ExtractToFile(dest,true);
                        if(Sha(dest)!=f.Value)throw new InvalidDataException("更新包内文件校验失败，已放弃本次更新。");
                    }
                }
            });
            var pending=Json.Serialize(new{version=plan.Version,from=LocalVersion().ToString(),files=plan.Changed});
            File.WriteAllText(Path.Combine(dir,"pending.json.tmp"),pending,Utf8);
            File.Move(Path.Combine(dir,"pending.json.tmp"),Path.Combine(dir,"pending.json"));
        }catch{
            try{if(Directory.Exists(staged))Directory.Delete(staged,true);}catch{}
            throw;
        }finally{try{File.Delete(zip);}catch{}}
    }

    // ---- apply, called by the launcher before the window opens ----
    // Each target is renamed aside, then the verified copy is put in place, so
    // a running executable and hard-linked copies are never written through.
    // Any failure restores every renamed file.
    internal static bool Pending(string home){return File.Exists(Path.Combine(Dir(home),"pending.json"));}
    // keepIfBusy: applied right after the window closed, a file may still be in
    // use for a moment. Then everything is rolled back and the staged update is
    // kept for the next start instead of being discarded.
    internal static void Apply(string home,bool keepIfBusy=false){
        string dir=Dir(home),pendingFile=Path.Combine(dir,"pending.json"),staged=Path.Combine(dir,"staged");
        Clean();
        if(!File.Exists(pendingFile))return;
        var done=new List<Tuple<string,string>>();
        Dictionary<string,object> pending=null;
        bool kept=false;
        try{
            pending=Json.Deserialize<Dictionary<string,object>>(File.ReadAllText(pendingFile,Utf8));
            Version v;
            if(!Version.TryParse(S(pending,"version"),out v)||v<=LocalVersion())throw new InvalidDataException("skip");
            var files=(Dictionary<string,object>)pending["files"];
            foreach(var f in files){
                var src=Path.Combine(staged,f.Key.Replace('/','\\'));
                if(!Allowed(f.Key)||!File.Exists(src)||Sha(src)!=(f.Value??"").ToString())throw new InvalidDataException("暂存的更新文件不完整。");
            }
            // release.json goes last, so a half-applied update never reports the new version.
            foreach(var f in files.OrderBy(f=>f.Key=="FretFlow/release.json"?1:0)){
                var target=Target(f.Key);string aside=null;
                Directory.CreateDirectory(Path.GetDirectoryName(target));
                if(File.Exists(target)){aside=target+".ffold-"+Guid.NewGuid().ToString("N").Substring(0,8);File.Move(target,aside);}
                done.Add(Tuple.Create(target,aside));
                File.Copy(Path.Combine(staged,f.Key.Replace('/','\\')),target);
            }
            var backup=Path.Combine(dir,"backup");
            if(Directory.Exists(backup))Directory.Delete(backup,true);
            foreach(var d in done.Where(d=>d.Item2!=null)){
                var rel=d.Item1.Substring(Root.Length+1);
                var keep=Path.Combine(backup,rel);
                Directory.CreateDirectory(Path.GetDirectoryName(keep));
                try{File.Copy(d.Item2,keep,true);File.Delete(d.Item2);}catch{}
            }
            File.WriteAllText(Path.Combine(dir,"applied.json"),Json.Serialize(new{version=S(pending,"version"),from=S(pending,"from"),files=done.Count}),Utf8);
            if(done.Any(d=>string.Equals(d.Item1,Path.Combine(Root,"启动弦境.exe"),StringComparison.OrdinalIgnoreCase)))RestartRequested=true;
        }catch(Exception e){
            for(int i=done.Count-1;i>=0;i--){
                try{if(File.Exists(done[i].Item1))File.Delete(done[i].Item1);}catch{}
                try{if(done[i].Item2!=null)File.Move(done[i].Item2,done[i].Item1);}catch{}
            }
            kept=keepIfBusy&&(e is IOException||e is UnauthorizedAccessException);
            if(!kept&&e.Message!="skip")try{File.WriteAllText(Path.Combine(dir,"failed.txt"),e.Message,Utf8);}catch{}
        }finally{
            if(!kept){
                try{File.Delete(pendingFile);}catch{}
                try{if(Directory.Exists(staged))Directory.Delete(staged,true);}catch{}
            }
        }
    }
    // Old copies of a running executable can only be removed after it exits.
    static void Clean(){
        try{foreach(var f in Directory.EnumerateFiles(Root,"*.ffold-*",SearchOption.AllDirectories))try{File.Delete(f);}catch{}}catch{}
    }
    internal static object TakeNotice(string home){
        string dir=Dir(home);
        try{
            var a=Path.Combine(dir,"applied.json");
            if(File.Exists(a)){var d=Json.Deserialize<Dictionary<string,object>>(File.ReadAllText(a,Utf8));File.Delete(a);return new{type="update",state="applied",version=S(d,"version"),from=S(d,"from")};}
            var f=Path.Combine(dir,"failed.txt");
            if(File.Exists(f)){var m=File.ReadAllText(f,Utf8);File.Delete(f);return new{type="update",state="failed",message=m};}
        }catch{}
        return null;
    }
}
