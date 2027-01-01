using System;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PixelOffice {
internal sealed partial class DockForm : Form {
    readonly bool probe;
    readonly string url,profile;
    readonly System.Windows.Forms.Timer timer=new System.Windows.Forms.Timer();
    readonly Label hint=new Label();
    readonly Panel strip=new Panel();
    readonly Color night=Color.FromArgb(12,21,39),panel=Color.FromArgb(21,37,60);
    WebView2 page;
    bool active,initialized,quitting,manualFold,large,settingUp,simulationOn=true;
    string mode="",generation="",state="",web="";
    IntPtr host=IntPtr.Zero,lastForeground=IntPtr.Zero;
    DateTime retryHost=DateTime.MinValue,lastUse=DateTime.UtcNow,retryAt=DateTime.MinValue,lastTicket=DateTime.MinValue;
    double scale=1;
    DateTime checkAt=DateTime.MinValue,raiseAt=DateTime.MinValue;
    DateTime lastPulse=DateTime.UtcNow,lastReport=DateTime.MinValue,lastWake=DateTime.MinValue;
    Font scaledFont;
    float fontSize;
    Rectangle lastBounds=Rectangle.Empty;
    protected override bool ShowWithoutActivation {get{return true;}}
    public DockForm(bool testing,int port,string folder) {
        probe=testing;profile=folder;url="http://127.0.0.1:"+port+"/#dock";
        Text="像素办公室";FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;
        StartPosition=FormStartPosition.Manual;AutoScaleMode=AutoScaleMode.None;
        BackColor=Color.FromArgb(52,80,109);ForeColor=Color.FromArgb(227,239,254);
        Font=new Font("Microsoft YaHei UI",9F);
        Bounds=new Rectangle(0,0,404,830);
        hint.Text="正在连接本机办公室…";hint.TextAlign=ContentAlignment.MiddleCenter;hint.BackColor=night;
        settingsFile=probe?Path.Combine(folder,"probe-"+port+".local.json"):Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"window.local.json");
        prefs=WindowSettings.Read(settingsFile,out settingsOk);
        CreateBar();InitWindow();
        timer.Interval=160;timer.Tick+=(s,e)=>RefreshFrame(false);
    }
    void State(string name){
        if(state==name)return;
        if(state=="collapsed"||name=="collapsed")ResetBall();
        state=name;Program.Send("state "+name);
        if(name=="expanded")lastPulse=DateTime.UtcNow;
        Post(name=="expanded"?"wake":"pause");
    }
    void Web(string name){
        lastPulse=DateTime.UtcNow;
        if(web==name&&(lastPulse-lastReport).TotalMilliseconds<3300)return;
        web=name;lastReport=lastPulse;Program.Send("web "+name);
    }
    protected override void CreateHandle(){
        // WinForms can widen a new taskbar window to the system minimum.
        // Restore the small, shaped control before its first paint.
        var target=Bounds;
        base.CreateHandle();
        if(manualFold&&Bounds!=target)Bounds=target;
    }
    protected override void OnHandleCreated(EventArgs e){
        base.OnHandleCreated(e);
        // WinForms can replace the HWND when the taskbar visibility changes.
        Host.SetFrame(Handle,manualFold);
    }
    public void BeginWatch() {
        if(!IsHandleCreated)CreateHandle();
        LayoutChildren(manualFold);
        var pipe=new Thread(ReadPipe){IsBackground=true,Name="Office parent pipe"};
        pipe.Start();
        Program.Send("hello");ReportWindow();
        if(probe){active=true;Program.Send("active");}
        timer.Start();
    }
    void ReadPipe(){
        try {
            string line;
            while((line=Console.In.ReadLine())!=null){
                string item=line;
                if(item.Length<=160)BeginInvoke((MethodInvoker)(()=>Receive(item)));
            }
        } catch {}
        try{BeginInvoke((MethodInvoker)Shutdown);}catch{}
    }
    void Shutdown(){
        if(quitting)return;
        quitting=true;timer.Stop();DropPage();Close();Application.ExitThread();
    }
    void Receive(string line){
        if(quitting)return;
        if(line=="quit"){Shutdown();return;}
        if(probe&&(line=="test-close"||line=="test-reopen")){
            simulationOn=line=="test-reopen";RefreshFrame(true);return;
        }
        if(Regex.IsMatch(line,@"^ticket \d{13}\.[0-9a-f]{32}\.[0-9a-f]{64}$")){
            Post(line);return;
        }
        if(line.StartsWith("orb ",StringComparison.Ordinal)){ReadBall(line);return;}
        if(ProbeInput(line))return;
        if(!Regex.IsMatch(line,@"^layout (full|native) \d{1,10}$"))return;
        string[] s=line.Split(' ');
        bool changed=generation!=s[2];
        if(changed&&manualFold)ResetBall();
        if(changed&&!floating)manualFold=false;
        if(changed&&!manualFold&&page!=null&&initialized&&(floating||s[1]!="native"))Post("sync");
        generation=s[2];mode=s[1];RefreshFrame(true);
    }
    void Post(string message){
        try{
            if(page!=null&&initialized&&String.Equals(page.CoreWebView2.Source,url,StringComparison.Ordinal))
                page.CoreWebView2.PostWebMessageAsString(message);
        }catch(InvalidOperationException ex){Program.Record(ex);}
    }
    void Withdraw(){
        if(probe)return;
        if(Visible)Hide();
        if(Host.Topmost(Handle))Host.Release(Handle);
        checkAt=DateTime.MinValue;
    }
    void ConfirmVisibility(Rectangle work,Rectangle pos,bool force){
        if(probe||(!force&&DateTime.UtcNow<checkAt))return;
        checkAt=DateTime.UtcNow.AddMilliseconds(640);
        bool front=Host.ForegroundIs(host,Handle);
        if(!front){Withdraw();return;}
        int hits=Host.ExposedPoints(Handle,work);
        bool pinned=Host.Topmost(Handle);
        if((!pinned||hits<4)&&DateTime.UtcNow>=raiseAt){
            raiseAt=DateTime.UtcNow.AddSeconds(2);
            if(Host.Place(Handle,host,pos)){
                Program.Send("raised");
                hits=Host.ExposedPoints(Handle,work);
                pinned=Host.Topmost(Handle);
            }
        }
        var actual=Bounds;
        Program.Send("seen "+hits+" "+(pinned?1:0)+" "+(Host.ForegroundIs(host,Handle)?1:0)+" "+actual.Width+" "+actual.Height);
    }
    void RefreshFrame(bool force){
        if(quitting||skipFrame||moving!=DragEdge.None)return;
        if(!probe&&!floating){
            var front=Host.GetForegroundWindow();
            if(front!=lastForeground||(host==IntPtr.Zero&&DateTime.UtcNow>retryHost)){
                retryHost=DateTime.UtcNow.AddSeconds(4);
                lastForeground=front;force=true;
                if(front!=Handle)host=Host.IsCodex(front)?front:IntPtr.Zero;
            }
        }
        Rectangle frame=new Rectangle(0,0,1440,920);
        double dpi=1;
        bool focus=floating||(probe?simulationOn:Host.Area(host,out frame,out dpi));
        if(focus!=active){
            active=focus;mode="";force=true;
            Program.Send(active?"active":"inactive");
        }
        if(floating){FloatFrame(force);return;}
        if(!active||mode==""||mode=="native"){
            Withdraw();
            State(active&&mode=="native"?"native":"standby");
            TrimPage();return;
        }
        Rectangle work=probe?frame:Screen.FromHandle(host).WorkingArea;
        var vis=Rectangle.Intersect(frame,work);
        if(vis.Width<325*dpi||vis.Height<245*dpi){Withdraw();State("hidden");TrimPage();return;}
        bool folded=manualFold;
        Rectangle pos=Geometry.Position(frame,work,dpi,folded,large);
        if(force||lastBounds!=pos||scale!=dpi||(folded&&Bounds!=pos)||(!Visible&&!probe)){
            lastBounds=pos;scale=dpi;
            Bounds=pos;
            LayoutChildren(folded);
            if(!probe){
                if(!Host.ForegroundIs(host,Handle)){Withdraw();return;}
                if(!Visible)Show();
                if(!Host.Place(Handle,host,pos)){Withdraw();return;}
                checkAt=DateTime.MinValue;
            }
        }
        State(folded?"collapsed":"expanded");
        ConfirmVisibility(work,pos,force);
        KeepPage(folded);
    }
    void KeepPage(bool folded){
        if(folded){TickBall(DateTime.UtcNow);TrimPage();return;}
        lastUse=DateTime.UtcNow;
        if(page==null&&DateTime.UtcNow>=retryAt&&!settingUp)LoadPage();
        if(page!=null&&!settingUp&&web!="manual"){
            var silence=(DateTime.UtcNow-lastPulse).TotalSeconds;
            if(silence>6&&(DateTime.UtcNow-lastWake).TotalSeconds>4){
                lastWake=DateTime.UtcNow;Post("wake");
            }
            if(silence>22){
                Program.Send("error MissingPulse");
                FailPage();
            }
        }
    }
    void TrimPage(){
        if(page!=null&&(DateTime.UtcNow-lastUse).TotalSeconds>65&&!settingUp)DropPage();
    }
    void DropPage(){
        var old=page;page=null;initialized=false;
        if(old!=null){
            try{Controls.Remove(old);old.Dispose();}catch(Exception ex){Program.Record(ex);}
        }
        Web("cold");
    }
    void FailPage(){
        DropPage();Web("failed");retryAt=DateTime.UtcNow.AddSeconds(8);
        hint.Text="像素办公室正在重新连接…";
    }
    async void LoadPage(){
        settingUp=true;Web("loading");
        hint.Text="正在连接本机办公室…";
        try {
            Directory.CreateDirectory(profile);
            var options=new CoreWebView2EnvironmentOptions("--disable-background-networking --disable-sync --no-first-run");
            var env=await CoreWebView2Environment.CreateAsync(null,profile,options);
            if(quitting||IsDisposed)return;
            var control=new WebView2{Bounds=hint.Bounds,DefaultBackgroundColor=night,TabStop=true};
            page=control;Controls.Add(page);page.Visible=!manualFold;
            if(manualFold)open.BringToFront();else page.BringToFront();
            var handle=page.Handle;
            await control.EnsureCoreWebView2Async(env);
            if(quitting||page!=control)return;
            var core=control.CoreWebView2;
            var settings=core.Settings;
            settings.AreDevToolsEnabled=false;settings.AreDefaultContextMenusEnabled=false;
            settings.AreHostObjectsAllowed=false;settings.IsWebMessageEnabled=true;
            settings.IsStatusBarEnabled=false;settings.AreDefaultScriptDialogsEnabled=false;
            settings.IsZoomControlEnabled=false;settings.IsPinchZoomEnabled=false;
            settings.AreBrowserAcceleratorKeysEnabled=false;settings.IsGeneralAutofillEnabled=false;
            settings.IsPasswordAutosaveEnabled=false;
            core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
            core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
            core.DownloadStarting+=(s,e)=>{e.Cancel=true;};
            core.NavigationStarting+=(s,e)=>{if(!String.Equals(e.Uri,url,StringComparison.Ordinal))e.Cancel=true;};
            core.FrameNavigationStarting+=(s,e)=>{e.Cancel=true;};
            core.ProcessFailed+=(s,e)=>{
                if(quitting||page!=control)return;
                Program.Send("error WebViewProcess "+e.ProcessFailedKind.ToString());
                if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited||
                   e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited)
                    BeginInvoke((MethodInvoker)(()=>{if(page==control)FailPage();}));
            };
            core.NavigationCompleted+=(s,e)=>{
                if(quitting||control!=page)return;
                if(!e.IsSuccess){
                    Program.Send("error Navigation "+e.WebErrorStatus.ToString());
                    BeginInvoke((MethodInvoker)(()=>{if(page==control)FailPage();}));
                }
            };
            core.WebMessageReceived+=(s,e)=>{
                if(quitting||control!=page||!String.Equals(e.Source,url,StringComparison.Ordinal))return;
                string msg;
                try{msg=e.TryGetWebMessageAsString();}catch{return;}
                if(msg=="ticket"){
                    if(state!="expanded")Post("pause");
                    if((DateTime.UtcNow-lastTicket).TotalMilliseconds<350)return;
                    lastTicket=DateTime.UtcNow;Program.Send("ticket");
                }else if(msg=="paired"||msg=="empty"||msg=="wait"||msg=="manual"){
                    Web(msg);
                }else if(msg!=null&&msg.StartsWith("appearance ",StringComparison.Ordinal)){
                    SetAppearance(msg);
                }else if(msg!=null&&msg.StartsWith("edge ",StringComparison.Ordinal)){
                    EdgeMessage(msg);
                }
            };
            initialized=true;
            core.Navigate(url);
        }catch(Exception ex){
            if(!quitting){Program.Fail(ex);FailPage();}
        } finally {
            settingUp=false;
            // A switch can arrive while the controller is being created.
            // Apply only the latest mode, including after a failed load.
            if(!quitting&&!IsDisposed&&ShowInTaskbar!=floating){
                ShowInTaskbar=floating;
                RefreshFrame(true);
            }
        }
    }
    protected override void Dispose(bool disposing){
        if(disposing){timer.Dispose();tips.Dispose();if(page!=null)DropPage();}
        base.Dispose(disposing);
        if(disposing&&scaledFont!=null){scaledFont.Dispose();scaledFont=null;}
    }
}
}

