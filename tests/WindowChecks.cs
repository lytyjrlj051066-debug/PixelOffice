using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Windows.Forms;

namespace PixelOffice {
internal static class WindowChecks {
    [STAThread]
    public static int Main(string[] args){
        try{
            AppDomain.CurrentDomain.AssemblyResolve+=(s,e)=>{
                string n=new AssemblyName(e.Name).Name;
                if(n!="Microsoft.Web.WebView2.Core"&&n!="Microsoft.Web.WebView2.WinForms")return null;
                return Assembly.LoadFrom(Path.Combine(args[0],n+".dll"));
            };
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Check(args[1],args.Length==3?args[2]:null);
            return 0;
        }catch(Exception ex){Console.Error.WriteLine(ex);return 1;}
    }
    internal static void Assert(bool good,string message){
        if(!good)throw new InvalidOperationException(message);
    }
    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Check(string folder,string preview){
        string file=Path.Combine(folder,"settings.json");
        bool ok;
        var p=WindowSettings.Read(file,out ok);
        Assert(ok&&!p.floating&&p.pinned&&!p.wide,"first launch");
        p.floating=true;
        var secondary=new Rectangle(-1920,-160,1920,1040);
        p.Remember(new Rectangle(-1720,-60,400,510),secondary,96);
        Assert(p.Save(file),"first save");
        p.pinned=false;
        Assert(p.Save(file),"atomic replacement");
        p=WindowSettings.Read(file,out ok);
        Assert(ok&&p.floating&&!p.pinned&&p.x==-1720,"negative screen location");
        Assert(FloatingGeometry.Restore(p,secondary,144,Rectangle.Empty)==new Rectangle(-1620,-10,600,765),"DPI change");
        Assert(FloatingGeometry.Restore(p,new Rectangle(0,0,1280,720),96,Rectangle.Empty)==new Rectangle(200,100,400,510),"removed monitor");
        var moved=FloatingGeometry.Drag(p.Box,new Point(-1700,-40),new Point(120,80),DragEdge.Move,new Rectangle(0,0,1920,1040),96,144);
        Assert(moved==new Rectangle(90,50,600,765),"DPI drag");
        foreach(int dpi in new[]{96,120,144,168,192,240,288}){
            var w=new Rectangle(-1200,-500,1600,1320);
            var size=new Size(1250,1020);
            Assert(FloatingGeometry.Hit(new Point(1,1),size,dpi)==(DragEdge.Top|DragEdge.Left),"top left");
            Assert(FloatingGeometry.Hit(new Point(1249,0),size,dpi)==(DragEdge.Top|DragEdge.Right),"top right");
            Assert(FloatingGeometry.Hit(new Point(0,1018),size,dpi)==(DragEdge.Bottom|DragEdge.Left),"bottom left");
            Assert(FloatingGeometry.Hit(new Point(1249,1019),size,dpi)==(DragEdge.Right|DragEdge.Bottom),"bottom right");
            Assert(FloatingGeometry.Hit(new Point(50,50),size,dpi)==DragEdge.None,"inside");
            var box=FloatingGeometry.Fit(new Rectangle(-940,-120,1050,940),w,dpi);
            foreach(int edge in new[]{1,2,4,5,6,8,9,10,16})foreach(int x in new[]{-5000,-54,0,76,5000})foreach(int y in new[]{-9999,0,57,8000}){
                var next=FloatingGeometry.Drag(box,Point.Empty,new Point(x,y),(DragEdge)edge,w,dpi,dpi);
                Assert(w.Contains(next)&&next.Width>=FloatingGeometry.Px(336,dpi)&&next.Height>=FloatingGeometry.Px(310,dpi),"bounded resize");
                Assert(w.Contains(FloatingGeometry.Compact(next,w,dpi)),"bounded tab");
            }
        }
        var tab=new WindowSettings();
        tab.Remember(new Rectangle(-110,842,900,700),secondary,96);
        Assert(FloatingGeometry.RestoreTab(tab,new Rectangle(0,0,1440,920),120)==new Rectangle(1302,872,138,48),"bottom right folded anchor after DPI change");
        Console.WriteLine("PASS geometry: 1260 move/resize cases, four corners, secondary/removed screen and DPI changes");
        File.WriteAllText(file,"{}");
        Assert(!WindowSettings.Read(file,out ok).floating&&!ok,"missing required settings");
        File.WriteAllText(file,new string('x',4097));
        Assert(!WindowSettings.Read(file,out ok).floating&&!ok,"oversized settings");
        Assert(!p.Save(Path.Combine(file,"test.json")),"non-writable path");
        Assert(Directory.GetFiles(folder,"*.tmp").Length==0,"orphan temp files");
        p.width=int.MaxValue;
        Assert(!p.Save(file),"invalid settings");
        Console.WriteLine("PASS preferences: first use, atomic replacement, bounds, invalid data, unavailable storage");
        using(var form=new DockForm(true,24685,folder))form.CheckControls(preview);
        using(var form=new DockForm(true,24685,folder))form.CheckRestored();
    }
}

internal sealed partial class DockForm {
    void Expect(bool good,string message){WindowChecks.Assert(good,message);}
    void ClickButton(BarButton target){
        target.CreateControl();
        InvokeOnClick(target,EventArgs.Empty);
    }
    void CheckStart(){
        settingUp=true;
        var hwnd=Handle;active=true;mode="full";RefreshFrame(true);
        Expect(!Visible&&hwnd!=IntPtr.Zero,"probe must remain invisible");
    }
    internal void CheckRestored(){
        CheckStart();
        Expect(floating&&manualFold&&!prefs.pinned&&state=="collapsed","folded startup");
        ClickButton(open);Expect(state=="expanded"&&floating&&!manualFold,"open after restart");
        Console.WriteLine("PASS folded restart and click-to-expand");
    }
    internal void CheckControls(string preview){
        CheckStart();
        Expect(!ShowInTaskbar&&!floating&&followButton.Selected&&!floatButton.Selected&&state=="expanded","default selection");
        var front=Host.GetForegroundWindow();
        Host.Pin(Handle,true);
        Expect(Host.Topmost(Handle)&&!Visible,"topmost on hidden handle");
        Host.Pin(Handle,false);
        Expect(!Host.Topmost(Handle)&&!Visible,"release on hidden handle");
        if(front==Host.GetForegroundWindow())Console.WriteLine("PASS Win32 pin and release on hidden handle without focus change");
        ClickButton(resize);Expect(large&&Width==496&&resize.Text=="还原","wide");
        ClickButton(fold);Expect(manualFold&&Width==40,"follow fold");
        ClickButton(open);Expect(!manualFold&&Width==496,"follow reopen");
        ClickButton(floatButton);Expect(ShowInTaskbar&&floating&&floatButton.Selected&&!followButton.Selected&&pinButton.Selected,"floating selection");
        ClickButton(pinButton);Expect(!prefs.pinned&&!pinButton.Selected&&pinButton.Text=="置顶","pin");
        ClickButton(fold);Expect(manualFold&&Width==110&&Height==38,"floating fold");
        Point start=Bounds.Location;
        BeginDrag(start,DragEdge.Move,open);
        MoveDrag(new Point(start.X-60,start.Y+64));
        ClickButton(open);
        Expect(manualFold&&Bounds.X==start.X-60&&Bounds.Y==start.Y+64,"release after drag must not expand");
        EndDrag();Application.DoEvents();
        BeginDrag(Bounds.Location,DragEdge.Move,open);ClickButton(open);
        Expect(!manualFold&&moving==DragEdge.None&&Width==496,"a normal click must expand");
        ClickButton(followButton);Expect(!ShowInTaskbar&&!floating&&large&&Width==496,"retained follow width");
        ClickButton(resize);Expect(!large&&Width==404,"restore normal width");
        for(int i=0;i<2;i++){
            if(i==1){ClickButton(floatButton);ClickButton(pinButton);}
            foreach(int dpi in new[]{96,120,144,168,192,240,288}){
                foreach(int logical in new[]{320,336,350,360,385,404,496,740}){
                    scale=dpi/96.0;
                    ClientSize=new Size(Px(logical),Px(550));LayoutChildren(false);
                    string name=(floating?"floating":"follow")+"-"+logical+"-"+dpi;
                    var action=floating?pinButton:resize;
                    Expect(followButton.Right<floatButton.Left&&floatButton.Right<action.Left&&action.Right<fold.Left&&fold.Right<=strip.Width,name+" overlap");
                    if(floating)Expect(grip.Width>=Px(14)&&grip.Right<=action.Left,name+" grip");
                    foreach(var b in new[]{followButton,floatButton,action,fold}){
                        var ink=TextRenderer.MeasureText(b.Text,b.Font,new Size(5000,5000),TextFormatFlags.SingleLine|TextFormatFlags.NoPadding);
                        Expect(ink.Width<=b.Width-2&&ink.Height<=b.Height,name+" clipped "+b.Text+" "+ink+" vs "+b.Size);
                    }
                    if(preview!=null&&((dpi==96&&(logical==336||logical==385||logical==404))||(logical==385&&(dpi==144||dpi==192))))PaintBar(Path.Combine(preview,name+".png"),false);
                }
            }
            scale=1;
            ClientSize=new Size(385,660);LayoutChildren(false);
            if(floating){
                ClickButton(pinButton);
                if(preview!=null)PaintBar(Path.Combine(preview,"unpinned.png"),false);
            }
            ClickButton(fold);
            if(preview!=null)PaintBar(Path.Combine(preview,floating?"floating-tab.png":"follow-tab.png"),true);
            if(!floating)ClickButton(open);
        }
        Expect(!Visible,"background checks cannot show windows");
        Console.WriteLine("PASS actual buttons: follow, width, switch, pin, collapse, tab drag, expand, 112 layouts");
    }
    void DrawControlBitmap(Bitmap target,Control child,int x,int y){
        using(var image=new Bitmap(child.Width,child.Height))
        using(var g=Graphics.FromImage(image)){
            g.Clear(child.BackColor);
            using(var e=new PaintEventArgs(g,child.ClientRectangle)){
                InvokePaintBackground(child,e);InvokePaint(child,e);
            }
            using(var canvas=Graphics.FromImage(target))canvas.DrawImageUnscaled(image,x,y);
        }
    }
    void PaintBar(string file,bool folded){
        int height=folded?Height:strip.Bottom;
        using(var image=new Bitmap(Width,height)){
            using(var g=Graphics.FromImage(image)){
                g.Clear(BackColor);
                using(var e=new PaintEventArgs(g,new Rectangle(0,0,Width,height)))OnPaint(e);
            }
            if(folded)DrawControlBitmap(image,open,open.Left,open.Top);
            else{
                DrawControlBitmap(image,strip,strip.Left,strip.Top);
                foreach(var b in new Control[]{followButton,floatButton,floating?pinButton:resize,fold,grip})
                    DrawControlBitmap(image,b,strip.Left+b.Left,strip.Top+b.Top);
            }
            image.Save(file,ImageFormat.Png);
        }
    }
}
}
