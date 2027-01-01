using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using System.Text.RegularExpressions;

namespace PixelOffice {
internal sealed partial class DockForm {
    readonly WindowSettings prefs;
    readonly string settingsFile;
    bool settingsOk,skipFrame,needsLayout,blockOpen,dragged,wasMinimized;
    bool floating { get {return prefs.floating;} }
    bool EdgeActive { get {return floating&&manualFold&&!prefs.edgeOff;} }
    bool EdgeVisible { get {return EdgeActive&&!(moving!=DragEdge.None&&dragged);} }
    Rectangle freeBox,freeWork,dragBox,dragWork,dragTab,looseOrb;
    int freeDpi=96,dragDpi;
    DragEdge moving=DragEdge.None;
    Point dragOrigin,dragMouse;
    Control dragOwner;
    DateTime lastMonitorCheck=DateTime.MinValue;
    void InitWindow(){
        large=prefs.wide;
        manualFold=floating&&prefs.folded;
        if(floating){
            RestoreWindow(Rectangle.Empty);
            // Size the very first hidden handle to its final silhouette.
            if(manualFold){scale=freeDpi/96.0;Bounds=FloatingBounds();}
            ShowInTaskbar=true;
        }
        SetBarState();
        MouseDown+=(s,e)=>{
            if(!floating||manualFold||e.Button!=MouseButtons.Left)return;
            var hit=FloatingGeometry.Hit(e.Location,ClientSize,freeDpi);
            if(hit!=DragEdge.None)BeginDrag(PointToScreen(e.Location),hit);
        };
        MouseMove+=(s,e)=>{
            if(!floating)return;
            if(moving!=DragEdge.None){if(dragOwner==this)MoveDrag(PointToScreen(e.Location));}
            else Cursor=manualFold?Cursors.Default:EdgeCursor(FloatingGeometry.Hit(e.Location,ClientSize,freeDpi));
        };
        MouseUp+=FinishDrag;
        MouseCaptureChanged+=LostDrag;
    }
    static Cursor EdgeCursor(DragEdge hit){
        switch(hit){
            case DragEdge.Left: case DragEdge.Right:return Cursors.SizeWE;
            case DragEdge.Top: case DragEdge.Bottom:return Cursors.SizeNS;
            case DragEdge.Top|DragEdge.Left:case DragEdge.Bottom|DragEdge.Right:return Cursors.SizeNWSE;
            case DragEdge.Top|DragEdge.Right:case DragEdge.Bottom|DragEdge.Left:return Cursors.SizeNESW;
            case DragEdge.Move:return Cursors.SizeAll;
        }
        return Cursors.Default;
    }
    void BindCaptionDrag(Control owner){
        owner.MouseDown+=StartCaptionDrag;
        owner.MouseMove+=(s,e)=>{if(dragOwner==owner)MoveDrag(owner.PointToScreen(e.Location));};
        owner.MouseUp+=FinishDrag;
        owner.MouseCaptureChanged+=LostDrag;
    }
    void FinishDrag(object sender,MouseEventArgs e){
        if(dragOwner==sender&&e.Button==MouseButtons.Left)EndDrag();
    }
    void LostDrag(object sender,EventArgs e){
        if(dragOwner==sender&&!dragOwner.Capture)EndDrag();
    }
    void StartCaptionDrag(object sender,MouseEventArgs e){
        if(!floating||e.Button!=MouseButtons.Left)return;
        Control origin=(Control)sender;
        BeginDrag(origin.PointToScreen(e.Location),DragEdge.Move,origin);
    }
    void BeginDrag(Point where,DragEdge edge,Control owner=null){
        if(!floating||moving!=DragEdge.None)return;
        dragOrigin=where;dragBox=freeBox;dragWork=freeWork;dragDpi=freeDpi;
        dragTab=Bounds;
        moving=edge;dragged=false;blockOpen=false;dragOwner=owner??this;
        Cursor=EdgeCursor(moving);
        if(!probe)dragOwner.Capture=true;
    }
    void MoveDrag(Point mouse){
        if(moving==DragEdge.None||!floating)return;
        if(!dragged&&Math.Abs(mouse.X-dragOrigin.X)<Px(3)&&Math.Abs(mouse.Y-dragOrigin.Y)<Px(3))return;
        bool first=!dragged;
        dragged=true;
        if(manualFold)blockOpen=true;
        var work=dragWork;
        if(!probe&&moving==DragEdge.Move)work=Screen.FromPoint(mouse).WorkingArea;
        int dpi=work==dragWork?dragDpi:(work==freeWork?freeDpi:Host.MonitorDpi(work));
        if(EdgeActive){
            // While the pointer is down show the original 60-DIP orb. Keep
            // the grip point under the pointer when size, DPI or shape changes.
            dragMouse=mouse;
            int side=FloatingGeometry.Px(AgentOrb.Side,dpi);
            var pos=new Rectangle(mouse.X-FloatingGeometry.GrabOffset(dragOrigin.X-dragTab.X,dragTab.Width,side),
                                  mouse.Y-FloatingGeometry.GrabOffset(dragOrigin.Y-dragTab.Y,dragTab.Height,side),side,side);
            looseOrb=FloatingGeometry.Compact(pos,work,dpi);
            if(work!=freeWork||dpi!=freeDpi){
                var anchor=new Point(dragBox.X,dragBox.Y);
                freeBox=FloatingGeometry.Drag(dragBox,anchor,mouse,DragEdge.Move,work,dragDpi,dpi);
                freeWork=work;freeDpi=dpi;
            }
            PlaceFloating(first);return;
        }
        var next=FloatingGeometry.Drag(dragBox,dragOrigin,mouse,moving,work,dragDpi,dpi);
        if(manualFold){
            var thumb=FloatingGeometry.Compact(new Rectangle(mouse.X-(int)Math.Round((dragOrigin.X-dragBox.X)*dpi/(double)dragDpi),
                    mouse.Y-(int)Math.Round((dragOrigin.Y-dragBox.Y)*dpi/(double)dragDpi),next.Width,next.Height),work,dpi);
            next.Location=thumb.Location;
        }
        if(next==freeBox&&freeDpi==dpi)return;
        freeBox=next;freeDpi=dpi;freeWork=work;PlaceFloating(false);
    }
    void EndDrag(){
        if(moving==DragEdge.None)return;
        var owner=dragOwner;
        moving=DragEdge.None;dragOwner=null;
        if(!probe&&owner.Capture)owner.Capture=false;
        Cursor=Cursors.Default;
        if(dragged){
            if(EdgeActive){
                FloatingGeometry.RememberEdge(prefs,dragMouse,dragTab,dragOrigin,freeWork,freeDpi);
                SetBallHint();PlaceFloating(true);
                SendEdge("current");
            }
            SaveWindow();
        }
        // A Button can raise Click just before MouseUp. Keep that click suppressed
        // until the current message ends, but leave genuine clicks to the button.
        if(blockOpen){
            if(IsHandleCreated&&!quitting)BeginInvoke((MethodInvoker)(()=>blockOpen=false));
            else blockOpen=false;
        }
    }
    void RestoreWindow(Rectangle from){
        Rectangle candidate=prefs.width>0?prefs.Box:from;
        var work=probe?new Rectangle(0,0,1440,920):
            (candidate.IsEmpty?Screen.PrimaryScreen:manualFold?Screen.FromPoint(candidate.Location):Screen.FromRectangle(candidate)).WorkingArea;
        int dpi=probe?96:Host.MonitorDpi(work);
        freeWork=work;freeDpi=dpi;
        freeBox=FloatingGeometry.Restore(prefs,work,dpi,from);
        if(manualFold&&prefs.edgeOff&&prefs.width>0)
            freeBox.Location=FloatingGeometry.RestoreTab(prefs,work,dpi).Location;
        needsLayout=false;
    }
    void ReportWindow(){
        Program.Send("window "+(floating?"floating":"follow")+" "+(floating&&prefs.pinned?"1":"0")+" "+(settingsOk?"1":"0"));
    }
    void SaveWindow(){
        if(floating) {
            prefs.Remember(freeBox,freeWork,freeDpi);
            prefs.folded=manualFold;
        }
        prefs.wide=large;
        settingsOk=prefs.Save(settingsFile);
        ReportWindow();
        if(settingsOk)tips.SetToolTip(floatButton,floatButton.AccessibleDescription);
        else{
            Program.Send("error PreferencesNotSaved");
            tips.SetToolTip(floatButton,"窗口设置暂时无法保存。请检查程序目录的写入权限。");
        }
    }
    void SetFold(bool value){
        if(manualFold==value)return;
        if(moving!=DragEdge.None)EndDrag();
        if(!value&&EdgeActive)freeBox=FloatingGeometry.OpenInward(freeBox,freeWork,freeDpi,prefs);
        manualFold=value;
        if(floating){
            if(!value)freeBox=FloatingGeometry.Fit(freeBox,freeWork,freeDpi);
            SaveWindow();
        }
        RefreshFrame(true);
    }
    void SetPin(bool value){
        if(!floating)return;
        prefs.pinned=value;SetBarState();
        if(!probe)Host.Pin(Handle,value);
        SaveWindow();RefreshFrame(true);
    }
    void SwitchWindow(bool toFree){
        if(toFree==floating||quitting)return;
        if(moving!=DragEdge.None)EndDrag();
        if(floating)prefs.Remember(freeBox,freeWork,freeDpi);
        var previous=Bounds;
        skipFrame=true;
        try{
            prefs.floating=toFree;
            prefs.folded=manualFold=false;
            if(toFree)RestoreWindow(previous);
            Cursor=Cursors.Default;
            // WinForms recreates the parent and child HWNDs on this change.
            // WebView2 needs its original parent until controller creation ends.
            if(!settingUp||page==null||initialized)ShowInTaskbar=toFree;
            if(!probe&&!toFree&&Host.Topmost(Handle))Host.Pin(Handle,false);
            SetBarState();SaveWindow();
            lastBounds=Rectangle.Empty;checkAt=DateTime.MinValue;
            lastForeground=IntPtr.Zero;retryHost=DateTime.MinValue;
        }finally{skipFrame=false;}
        RefreshFrame(true);
    }

    Rectangle FloatingBounds(){
        if(!manualFold)return freeBox;
        if(!EdgeActive)return FloatingGeometry.Compact(freeBox,freeWork,freeDpi);
        return EdgeVisible?FloatingGeometry.Docked(freeWork,freeDpi,prefs):looseOrb;
    }
    void PlaceFloating(bool force){
        var box=FloatingBounds();
        double dpi=freeDpi/96.0;
        if(force||box!=lastBounds||scale!=dpi||(manualFold&&Bounds!=box)||(!probe&&!Visible)){
            bool resized=box.Size!=lastBounds.Size||scale!=dpi;
            scale=dpi;lastBounds=box;
            if(Bounds!=box)Bounds=box;
            if(force||resized)LayoutChildren(manualFold);
            if(!probe){
                if(!Visible)Show();
                if(Host.Topmost(Handle)!=prefs.pinned)Host.Pin(Handle,prefs.pinned);
            }
        }
    }
    void FloatFrame(bool force){
        if(!probe&&WindowState==FormWindowState.Minimized){
            wasMinimized=true;State("hidden");TrimPage();return;
        }
        if(wasMinimized){wasMinimized=false;force=true;}
        if(!probe&&(needsLayout||DateTime.UtcNow>=lastMonitorCheck)){
            lastMonitorCheck=DateTime.UtcNow.AddSeconds(3);
            Rectangle where=FloatingBounds();
            Rectangle work=Screen.FromRectangle(where).WorkingArea;
            if(needsLayout||work!=freeWork||Host.MonitorDpi(work)!=freeDpi){
                prefs.Remember(freeBox,freeWork,freeDpi);
                RestoreWindow(where);force=true;
            }
        }
        PlaceFloating(force);
        State(manualFold?"collapsed":"expanded");
        if(!probe&&(force||DateTime.UtcNow>=checkAt)){
            checkAt=DateTime.UtcNow.AddMilliseconds(1000);
            // Never raise an unpinned window during polling. Other apps may cover it.
            bool pinned=Host.Topmost(Handle);
            if(pinned!=prefs.pinned)Host.Pin(Handle,prefs.pinned);
            var actual=Bounds;
            Program.Send("seen "+Host.ExposedPoints(Handle,freeWork)+" "+(Host.Topmost(Handle)?1:0)+" "+
                (Host.GetForegroundWindow()==Handle?1:0)+" "+actual.Width+" "+actual.Height);
        }
        KeepPage(manualFold);
    }
    protected override void WndProc(ref Message msg){
        if(msg.Msg==0x007E||msg.Msg==0x02E0||msg.Msg==0x001A)needsLayout=true;
        base.WndProc(ref msg);
    }
    void SendEdge(string action){
        Post("edge "+action+(prefs.edgeOff?" 0 ":" 1 ")+(prefs.edgeLeft?"left ":"right ")+prefs.EdgeKey);
    }
    // The native preferences remain authoritative even when WebView2 is
    // asleep. A gallery preview never changes the on-screen window.
    bool EdgeMessage(string message){
        if(message=="edge get"){SendEdge("current");return true;}
        if(message==null||message.Length>32||moving!=DragEdge.None||quitting)return false;
        string[] a=message.Split(' ');
        if(a.Length!=5||a[0]!="edge"||a[1]!="set"||(a[2]!="0"&&a[2]!="1")||
           (a[3]!="left"&&a[3]!="right"))return false;
        int id=WindowSettings.StyleIndex(a[4]);
        if(id<0)return false;
        prefs.edgeOff=a[2]=="0";prefs.edgeLeft=a[3]=="left";prefs.edgeStyle=id;
        SetBallHint();SaveWindow();
        if(floating&&manualFold)RefreshFrame(true);
        SendEdge(settingsOk?"saved":"volatile");
        return true;
    }
    // Test-only pipe commands. An ordinary user window never accepts these.
    bool ProbeInput(string line){
        if(!probe||!line.StartsWith("test-",StringComparison.Ordinal))return false;
        if(line.StartsWith("test-edge ",StringComparison.Ordinal)){
            EdgeMessage(line.Substring(5));return true;
        }
        switch(line){
            case "test-float":SwitchWindow(true);return true;
            case "test-follow":SwitchWindow(false);return true;
            case "test-pin":SetPin(true);return true;
            case "test-unpin":SetPin(false);return true;
            case "test-fold":SetFold(true);return true;
            case "test-expand":SetFold(false);return true;
            case "test-width":if(!floating){large=!large;RefreshFrame(true);SaveWindow();}return true;
            case "test-orb":
                Program.Send("orb-view "+open.TaskKind+" "+open.Agents+" "+(open.Orb&&Region!=null?"1":"0"));
                return true;
            case "test-bounds":
                Program.Send("bounds "+Bounds.X+" "+Bounds.Y+" "+Bounds.Width+" "+Bounds.Height+" "+(floating?"floating":"follow")+" "+(prefs.pinned?"1":"0"));
                return true;
        }
        var m=Regex.Match(line,@"^test-drag (move|nw|se|left|right|top|bottom) (-?\d{1,5}) (-?\d{1,5})$");
        if(!m.Success||!floating)return false;
        var edge=DragEdge.Move;
        switch(m.Groups[1].Value){
            case "nw":edge=DragEdge.Left|DragEdge.Top;break;
            case "se":edge=DragEdge.Right|DragEdge.Bottom;break;
            case "left":edge=DragEdge.Left;break;
            case "right":edge=DragEdge.Right;break;
            case "top":edge=DragEdge.Top;break;
            case "bottom":edge=DragEdge.Bottom;break;
        }
        Point start=new Point(Bounds.X+12,Bounds.Y+12);
        BeginDrag(start,edge);
        MoveDrag(new Point(start.X+int.Parse(m.Groups[2].Value),start.Y+int.Parse(m.Groups[3].Value)));
        EndDrag();return true;
    }
}
}
