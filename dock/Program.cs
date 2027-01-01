using System;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using System.Drawing;
using System.Diagnostics;
using System.Text.RegularExpressions;

[assembly: AssemblyTitle("像素办公室 · 跟随与悬浮窗口")]
[assembly: AssemblyProduct("像素办公室")]
[assembly: AssemblyVersion("0.8.1.0")]
[assembly: AssemblyFileVersion("0.8.1.0")]

namespace PixelOffice {
internal static class Program {
    static string componentPath;
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr LoadLibrary(string file);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);

    [STAThread]
    static void Main(string[] args) {
        try {
            if(args.Length==1&&args[0]=="--check-host"){
                try {SetProcessDpiAwarenessContext(new IntPtr(-4));} catch (EntryPointNotFoundException) {}
                Inspect();return;
            }
            bool probe = args.Length==2 && args[0]=="--probe";
            int port = 17641;
            if (args.Length>0 && (!probe || !int.TryParse(args[1],out port) || port<1024 || port>65535)) return;
            if (!Environment.Is64BitProcess) return;
            try {SetProcessDpiAwarenessContext(new IntPtr(-4));} catch (EntryPointNotFoundException) {}
            var local=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..","dock-data"));
            var office=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                    @"Microsoft Office\root\Office16\ADDINS\Microsoft Power Query for Excel Integrated\bin");
            var preferred=Environment.GetEnvironmentVariable("PIXEL_OFFICE_WEBVIEW2");
            componentPath=String.IsNullOrWhiteSpace(preferred)?office:preferred;
            if (!Regex.IsMatch(componentPath,@"^[a-zA-Z]:[\\/]")) {Send("web failed");return;}
            componentPath=Path.GetFullPath(componentPath);
            foreach(var name in new[]{"WebView2Loader.dll","Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.WinForms.dll"}){
                if(!File.Exists(Path.Combine(componentPath,name))){Send("web failed");return;}
            }
            if (LoadLibrary(Path.Combine(componentPath,"WebView2Loader.dll"))==IntPtr.Zero) {Send("web failed");return;}
            AppDomain.CurrentDomain.AssemblyResolve+=(sender,eventArgs)=>{
                var name=new AssemblyName(eventArgs.Name).Name;
                if(name!="Microsoft.Web.WebView2.Core" && name!="Microsoft.Web.WebView2.WinForms") return null;
                return Assembly.LoadFrom(Path.Combine(componentPath,name+".dll"));
            };
            using (var instance=new Mutex(false,probe?null:@"Local\PixelOfficeDock-17641")){
                try { if (!instance.WaitOne(0,false)) return; } catch(AbandonedMutexException){}
                try {Run(probe,port,local);} finally {instance.ReleaseMutex();}
            }
        } catch(Exception ex){Fail(ex);}
    }
    static void Inspect(){
        bool valid=false,renderable=false,foreground=false;
        foreach(string name in new[]{"ChatGPT","Codex"}){
            foreach(var proc in Process.GetProcessesByName(name)){
                using(proc){
                    try{
                        IntPtr hwnd=proc.MainWindowHandle;
                        if(!Host.IsCodex(hwnd))continue;
                        valid=true;
                        Rectangle area;double scale;
                        if(Host.Area(hwnd,out area,out scale)){
                            var work=Screen.FromHandle(hwnd).WorkingArea;
                            var frame=Geometry.Position(area,work,scale,false,false);
                            renderable|=work.Contains(frame)&&frame.Width>=320*scale;
                            foreground|=hwnd==Host.GetForegroundWindow();
                        }
                    }catch(InvalidOperationException){}
                }
            }
        }
        Send("package="+valid+" usable="+renderable+" active="+foreground);
    }
    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Run(bool probe,int port,string local) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.ThreadException+=(s,e)=>Record(e.Exception);
        using(var controller=new DockForm(probe,port,local)) {
            var context=new ApplicationContext();
            controller.FormClosed+=(s,e)=>context.ExitThread();
            controller.BeginWatch();
            Application.Run(context);
        }
    }
    public static void Send(string message) {
        try {Console.Out.WriteLine(message);Console.Out.Flush();}catch(IOException){}
    }
    public static void Record(Exception ex){
        var method=ex.TargetSite==null?"":ex.TargetSite.Name;
        method=Regex.Replace(method,"[^a-zA-Z0-9_.]","");
        if(method.Length>25)method=method.Substring(0,25);
        Send("error "+ex.GetType().Name+" "+ex.HResult.ToString("x8")+" "+method);
    }
    public static void Fail(Exception ex){Record(ex);Send("web failed");}
}

internal static class Host {
    [StructLayout(LayoutKind.Sequential)] struct RECT {public int left,top,right,bottom;}
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out RECT rect);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd,IntPtr z,int x,int y,int w,int h,uint flags);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access,bool inherit,uint id);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern int GetPackageFamilyName(IntPtr handle,ref uint size,StringBuilder name);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int id,out RECT value,int size);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint flags);
    [DllImport("user32.dll")] static extern bool IsChild(IntPtr parent,IntPtr child);
    [DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")] static extern IntPtr GetWindowLongPtr(IntPtr h,int field);
    [DllImport("dwmapi.dll",EntryPoint="DwmGetWindowAttribute")] static extern int DwmFlag(IntPtr h,int id,out int value,int size);
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h,int id,ref int value,int size);

    // No title, UI elements, input or image capture. Only our own HWND is moved.
    public static bool IsCodex(IntPtr h) {
        uint pid;
        if (h==IntPtr.Zero||GetWindowThreadProcessId(h,out pid)==0) return false;
        var p=OpenProcess(0x1000,false,pid);
        if(p==IntPtr.Zero) return false;
        try {
            uint len=200;
            var family=new StringBuilder(200);
            if(GetPackageFamilyName(p,ref len,family)!=0 ||
               !String.Equals(family.ToString(),"OpenAI.Codex_2p2nqsd0c76g0",StringComparison.OrdinalIgnoreCase))return false;
            using(var proc=Process.GetProcessById((int)pid)){
                var name=proc.ProcessName;
                return String.Equals(name,"ChatGPT",StringComparison.OrdinalIgnoreCase)||String.Equals(name,"Codex",StringComparison.OrdinalIgnoreCase);
            }
        } catch {return false;} finally {CloseHandle(p);}
    }
    public static bool Area(IntPtr h,out Rectangle area,out double dpi) {
        area=Rectangle.Empty;dpi=1;
        if(h==IntPtr.Zero||!IsWindowVisible(h)||IsIconic(h))return false;
        int cloaked;
        if(DwmFlag(h,14,out cloaked,4)==0&&cloaked!=0)return false;
        RECT r;
        if(DwmGetWindowAttribute(h,9,out r,16)!=0&&!GetWindowRect(h,out r))return false;
        uint scale=GetDpiForWindow(h);
        dpi=scale==0?1:scale/96.0;
        area=Rectangle.FromLTRB(r.left,r.top,r.right,r.bottom);
        return area.Width>=336*dpi&&area.Height>=260*dpi;
    }
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(Point pt,uint flags);
    [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr monitor,int kind,out uint x,out uint y);
    public static int MonitorDpi(Rectangle work){
        try {
            var point=new Point(work.X+work.Width/2,work.Y+work.Height/2);
            uint x,y;
            if(GetDpiForMonitor(MonitorFromPoint(point,2),0,out x,out y)==0&&x>=48&&x<=960)return (int)x;
        }catch(DllNotFoundException){}catch(EntryPointNotFoundException){}
        return 96;
    }
    public static void Pin(IntPtr own,bool value){
        SetWindowPos(own,new IntPtr(value?-1:-2),0,0,0,0,NO_FOCUS|0x0001|0x0002);
    }
    public static void SetFrame(IntPtr own,bool orb){
        // Windows 11 can draw a rounded rectangle outside the custom orb region.
        // These are per-HWND preferences. Older DWM versions ignore unsupported attributes.
        const int DWMWA_WINDOW_CORNER_PREFERENCE=33,DWMWA_BORDER_COLOR=34;
        const int DWMWCP_DONOTROUND=1,DWMWCP_ROUND=2;
        const int DWMWA_COLOR_NONE=-2,DWMWA_COLOR_DEFAULT=-1;
        int corners=orb?DWMWCP_DONOTROUND:DWMWCP_ROUND;
        int border=orb?DWMWA_COLOR_NONE:DWMWA_COLOR_DEFAULT;
        try {
            DwmSetWindowAttribute(own,DWMWA_BORDER_COLOR,ref border,sizeof(int));
            DwmSetWindowAttribute(own,DWMWA_WINDOW_CORNER_PREFERENCE,ref corners,sizeof(int));
        }catch(DllNotFoundException){}catch(EntryPointNotFoundException){}
    }
    const uint NO_FOCUS=0x0010|0x0200;
    public static bool ForegroundIs(IntPtr host,IntPtr own) {
        var front=GetForegroundWindow();
        return host!=IntPtr.Zero&&(front==host||front==own);
    }
    public static bool Place(IntPtr own,IntPtr host,Rectangle r) {
        // The only window whose z-order we change is our own. Do not activate it.
        if(!ForegroundIs(host,own))return false;
        return SetWindowPos(own,new IntPtr(-1),r.Left,r.Top,r.Width,r.Height,NO_FOCUS|0x0040);
    }
    public static void Release(IntPtr own) {
        SetWindowPos(own,new IntPtr(-2),0,0,0,0,NO_FOCUS|0x0001|0x0002|0x0080);
    }
    public static bool Topmost(IntPtr own) {
        return (GetWindowLongPtr(own,-20).ToInt64()&8L)!=0;
    }
    public static int ExposedPoints(IntPtr own,Rectangle work) {
        RECT r;int cloaked;
        if(!IsWindowVisible(own)||IsIconic(own)||!GetWindowRect(own,out r)||
           (DwmFlag(own,14,out cloaked,4)==0&&cloaked!=0))return 0;
        int w=r.right-r.left,h=r.bottom-r.top;
        if(w<12||h<30)return 0;
        int count=0;
        // Ask Windows which HWND receives a hit, without taking a screenshot
        // or sending any input. One header point and two rows in the content.
        for(int i=0;i<7;i++){
            int x=r.left+(i==0?w/2:w*(1+3*((i-1)%3))/8);
            int y=r.top+(i==0?Math.Min(14,h/8):i<=3?h*42/100:h*83/100);
            var point=new Point(x,y);
            if(!work.Contains(point))continue;
            var hit=WindowFromPoint(point);
            if(hit!=IntPtr.Zero&&(own==hit||GetAncestor(hit,2)==own||IsChild(own,hit)))count++;
        }
        return count;
    }
}
internal static class Geometry {
    public static Rectangle Position(Rectangle parent,Rectangle work,double scale,bool folded,bool large){
        Func<int,int> px=n=>(int)Math.Round(scale*n);
        var b=Rectangle.Intersect(work,parent);
        int top=b.Top+px(52),bottom=b.Bottom-px(12);
        if(folded){
            // The orb needs much less outside space than the expanded office.
            int side=px(AgentOrb.Side),gap=px(5);
            int left=work.Right-b.Right>=side+gap?b.Right+gap:b.Right-gap-side;
            int y=Math.Max(top,Math.Min(bottom-side,b.Top+b.Height*29/100));
            return new Rectangle(left,y,side,side);
        }
        int room=work.Right-b.Right-px(14);
        int width=px(large?496:404);
        bool outside=room>=px(350);
        width=Math.Min(width,outside?room:Math.Min(b.Width-px(14),Math.Max(px(325),b.Width*39/100)));
        int height=Math.Min(px(1020),bottom-top);
        int x=outside?b.Right+px(7):b.Right-width-px(9);
        return new Rectangle(x,top,Math.Max(1,width),Math.Max(1,height));
    }
}
}
