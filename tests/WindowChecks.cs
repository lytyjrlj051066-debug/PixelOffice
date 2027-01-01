using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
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
        Assert(FloatingGeometry.RestoreTab(tab,new Rectangle(0,0,1440,920),120)==new Rectangle(1365,845,75,75),"bottom right folded anchor after DPI change");
        Console.WriteLine("PASS geometry: 1260 move/resize cases, four corners, secondary/removed screen and DPI changes");
        CheckFollowPosition();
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
    static void CheckFollowPosition(){
        int cases=0;
        foreach(int dpi in new[]{96,120,144,168,192,240,288}){
            double scale=dpi/96.0;
            int side=FloatingGeometry.Px(AgentOrb.Side,dpi),gap=FloatingGeometry.Px(5,dpi);
            foreach(int origin in new[]{0,-4600})
            foreach(int room in new[]{-60,0,side+gap-1,side+gap,side*2,side*9})
            foreach(int height in new[]{260,540,1080})
            foreach(bool wide in new[]{true,false}){
                var work=new Rectangle(origin,-300,4500,3400);
                var host=new Rectangle(work.Right-room-1200,-270,1200,FloatingGeometry.Px(height,dpi));
                var r=Geometry.Position(host,work,scale,true,wide);
                var visible=Rectangle.Intersect(host,work);
                Assert(work.Contains(r)&&r.Width==side&&r.Height==side,"follow orb must fit the work area");
                Assert(r.Y>=visible.Top+FloatingGeometry.Px(52,dpi)&&r.Bottom<=visible.Bottom-FloatingGeometry.Px(12,dpi),"follow vertical anchor");
                if(room>=side+gap)Assert(r.Left==host.Right+gap,"use available outside space");
                else Assert(r.Right==visible.Right-gap,"keep orb inside right edge");
                cases++;
            }
        }
        Console.WriteLine("PASS follow orb anchoring: "+cases+" cases, maximized, boundary fit and DPI");
    }
}

internal sealed partial class DockForm {
    void Expect(bool good,string message){WindowChecks.Assert(good,message);}
    [DllImport("dwmapi.dll")]
    static extern int DwmGetWindowAttribute(IntPtr hwnd,int id,out int value,int size);
    bool canReadCorners;
    void CheckFrame(bool orb){
        // DrawToBitmap does not include the desktop compositor's rectangular outline.
        // Check the real HWND too. Corner preference is readable on Windows 11.
        int corner;
        int hr=DwmGetWindowAttribute(Handle,33,out corner,sizeof(int));
        if(hr==0)canReadCorners=true;
        if(canReadCorners)Expect(hr==0&&corner==(orb?1:2),
            "unexpected DWM corner preference for "+(orb?"orb":"expanded window")+": "+corner);
        Expect((Region!=null)==orb,"window shape must match the selected frame");
    }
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
        CheckFrame(true);
        ClickButton(open);Expect(state=="expanded"&&floating&&!manualFold,"open after restart");
        CheckFrame(false);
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
        Receive("layout full 9");
        ClickButton(fold);
        Expect(manualFold&&Width==60&&Height==60&&open.Bounds==ClientRectangle&&open.Orb,"follow orb");
        Expect(Region!=null&&!Region.IsVisible(0,0)&&Region.IsVisible(14,49)&&Region.IsVisible(50,49),"follow hit area");
        CheckFrame(true);
        Receive("orb 9 work 3");
        Expect(open.Agents==3&&open.TaskKind=="work"&&tips.GetToolTip(open).Contains("3 个"),"follow badge live");
        Expect(open.AccessibleDescription.Contains("跟随 Codex")&&!tips.GetToolTip(open).Contains("拖动"),"follow hint");
        BeginDrag(Bounds.Location,DragEdge.Move,open);
        Expect(moving==DragEdge.None,"follow anchor is not draggable");
        Receive("orb 9 wait 125");
        Expect(tips.GetToolTip(open).Contains("125 个")&&open.AccessibleName.Contains("待确认"),"attached wide count");
        KeepPage(true);
        lastBall=DateTime.UtcNow.AddSeconds(-8);RefreshFrame(false);
        Expect(open.Agents<0&&open.TaskKind=="unknown","attached expiry on normal timer");
        Receive("orb 9 work 8");Receive("layout full 10");
        Expect(!manualFold&&Width==496&&Region==null&&!open.Orb&&open.Agents<0,"follow chat change opens cleanly");
        CheckFrame(false);
        ClickButton(fold);Receive("orb 9 work 99");Expect(open.Agents<0,"late old chat total");
        Receive("orb 10 work 0");Expect(open.Agents==0,"real zero after new fold");
        ClickButton(open);Expect(!manualFold&&Width==496&&Region==null&&!open.Orb,"follow reopen");
        CheckFrame(false);
        ClickButton(floatButton);Expect(ShowInTaskbar&&floating&&floatButton.Selected&&!followButton.Selected&&pinButton.Selected,"floating selection");
        CheckFrame(false);
        ClickButton(pinButton);Expect(!prefs.pinned&&!pinButton.Selected&&pinButton.Text=="置顶","pin");
        ClickButton(fold);Expect(manualFold&&Width==60&&Height==60&&open.Bounds==ClientRectangle,"floating fold");
        CheckFrame(true);
        RecreateHandle();
        CheckFrame(true);
        CheckOrb(preview);
        Point start=Bounds.Location;
        BeginDrag(start,DragEdge.Move,open);
        MoveDrag(new Point(start.X-60,start.Y+64));
        ClickButton(open);
        Expect(manualFold&&Bounds.X==start.X-60&&Bounds.Y==start.Y+64,"release after drag must not expand");
        EndDrag();Application.DoEvents();
        BeginDrag(Bounds.Location,DragEdge.Move,open);ClickButton(open);
        Expect(!manualFold&&moving==DragEdge.None&&Width==496&&Region==null&&!open.Orb,"a normal click must expand and restore the rectangular window");
        CheckFrame(false);
        Console.WriteLine(canReadCorners?"PASS DWM frame: follow, floating, restored handle and expansion":"SKIP DWM preference readback unavailable");
        ClickButton(followButton);Expect(!ShowInTaskbar&&!floating&&large&&Width==496,"retained follow width");
        ClickButton(resize);Expect(!large&&Width==404,"restore normal width");
        var followImages=new System.Collections.Generic.Dictionary<int,byte[]>();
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
            UpdateBall("work",3);
            var original=ClientSize;
            foreach(int dpi in new[]{96,120,144,168,192,240,288}){
                scale=dpi/96.0;
                ClientSize=new Size(Px(AgentOrb.Side),Px(AgentOrb.Side));LayoutChildren(true);
                string name=(floating?"floating":"follow")+"-tab"+(dpi==96?"":"-"+dpi)+".png";
                var image=PaintBar(preview==null?null:Path.Combine(preview,name),true);
                if(!floating)followImages.Add(dpi,image);
                else Expect(System.Linq.Enumerable.SequenceEqual(followImages[dpi],image),"mismatched orb at "+dpi);
                if(preview!=null&&dpi==144){
                    UpdateBall("work",0);
                    PaintBar(Path.Combine(preview,(floating?"floating":"follow")+"-zero-144.png"),true);
                    UpdateBall("work",3);
                }
            }
            scale=1;ClientSize=original;LayoutChildren(true);
            if(!floating)ClickButton(open);
        }
        Expect(!Visible,"background checks cannot show windows");
        Console.WriteLine("PASS matched attached and free control bitmaps including the window region at 7 DPIs");
        Console.WriteLine("PASS actual buttons: follow, width, switch, pin, collapse, tab drag, expand, 112 layouts");
    }
    void CheckOrb(string preview){
        Expect(open.Orb&&Region!=null&&Region.IsVisible(30,30)&&Region.IsVisible(12,49)&&Region.IsVisible(50,49),"native click target");
        Expect(!Region.IsVisible(1,1)&&!Region.IsVisible(58,2)&&!Region.IsVisible(59,59),"desktop corners");
        Receive("layout full 17");
        Receive("orb 17 work 3");
        Expect(open.Agents==3&&open.TaskKind=="work"&&open.AccessibleName.Contains("3 个")&&tips.GetToolTip(open).Contains("不含主管"),"orb accessibility");
        Receive("orb 16 work 11");Receive("orb 17 work -3");Receive("orb 17 work 1234567");Receive("orb 17 bogus 2");
        Expect(open.Agents==3&&open.TaskKind=="work","invalid or stale pipe input");
        TickBall(lastBall.AddSeconds(9));
        Expect(open.Agents<0&&open.TaskKind=="unknown"&&AgentOrb.Label(open.Agents)=="–","stale data clears to dash");
        Receive("orb 17 wait 4");Receive("layout full 18");
        Expect(open.Agents<0&&manualFold,"no old total after switching");
        Receive("orb 17 work 18");
        Expect(open.Agents<0,"late reply ignored");
        Receive("orb 18 wait 0");
        Expect(open.Agents==0&&open.TaskKind=="wait","real zero");
        Receive("orb 18 done 125");
        Expect(AgentOrb.Label(open.Agents)=="99+"&&tips.GetToolTip(open).Contains("125 个"),"wide counts");
        foreach(int dpi in new[]{96,120,144,168,192,240,288}){
            int side=FloatingGeometry.Px(AgentOrb.Side,dpi);
            var size=new Size(side,side);
            foreach(var kind in new[]{"work","wait","done","stop","idle","unknown"}){
                foreach(int n in new[]{-1,0,3,10,99,125}){
                    using(var mask=AgentOrb.Outline(size,n))
                    using(var image=new Bitmap(side,side))
                    using(var g=Graphics.FromImage(image)){
                        g.Clear(Color.Transparent);AgentOrb.Paint(g,size,kind,n,false,false);
                        Expect(!mask.IsVisible(0,0)&&!mask.IsVisible(side-1,0)&&mask.IsVisible(side/2,side/2),"scaled silhouette");
                        Expect(image.GetPixel(0,0).A==0&&image.GetPixel(side/2,side/2).A>225,"transparent corners and opaque face");
                        Color gold=image.GetPixel(side*4/60,side*49/60);
                        Expect(gold.R>220&&gold.G>150&&gold.B<170,"yellow plate at all scales and counts");
                        if(preview!=null&&((dpi==144&&(kind=="work"||n==3))||(kind=="work"&&n==3&&dpi!=144)))
                            image.Save(Path.Combine(preview,"orb-"+kind+"-"+n+"-"+dpi+".png"),ImageFormat.Png);
                    }
                }
            }
        }
        Receive("orb 18 work 3");
        Console.WriteLine("PASS orb: pipe fencing, expiry, accessibility, gold, 252 scaled native renderings and silhouette");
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
    byte[] PaintBar(string file,bool folded){
        int height=folded?Height:strip.Bottom;
        using(var image=new Bitmap(Width,height)){
            using(var g=Graphics.FromImage(image)){
                g.Clear(BackColor);
                using(var e=new PaintEventArgs(g,new Rectangle(0,0,Width,height)))OnPaint(e);
            }
            if(folded){
                Expect(open.Orb&&open.Bounds==ClientRectangle&&Region!=null,"orb occupies the whole collapsed control");
                using(var g=Graphics.FromImage(image)){
                    g.Clear(Color.Transparent);
                    using(var source=new Bitmap(Width,Height)){
                        DrawControlBitmap(source,open,0,0);
                        g.SetClip(Region,System.Drawing.Drawing2D.CombineMode.Replace);
                        g.DrawImageUnscaled(source,0,0);
                    }
                }
            }
            else{
                DrawControlBitmap(image,strip,strip.Left,strip.Top);
                foreach(var b in new Control[]{followButton,floatButton,floating?pinButton:resize,fold,grip})
                    DrawControlBitmap(image,b,strip.Left+b.Left,strip.Top+b.Top);
            }
            using(var bytes=new MemoryStream()){
                image.Save(bytes,ImageFormat.Png);
                byte[] result=bytes.ToArray();
                if(file!=null)File.WriteAllBytes(file,result);
                return result;
            }
        }
    }
}
}
