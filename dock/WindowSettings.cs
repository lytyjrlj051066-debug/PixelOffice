using System;
using System.Drawing;
using System.IO;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;

namespace PixelOffice {
[DataContract]
internal sealed class WindowSettings {
    [DataMember(IsRequired=true)] public int version=1;
    [DataMember(IsRequired=true)] public bool floating;
    [DataMember(IsRequired=true)] public bool pinned=true;
    [DataMember(IsRequired=true)] public bool folded;
    [DataMember(IsRequired=true)] public bool wide;
    [DataMember(IsRequired=true)] public int x,y,width,height,workLeft,workTop;
    [DataMember(IsRequired=true)] public int dpi=96;

    // Keep version 1 readable by older builds. Missing optional values (all
    // zero) select the right, centered mecha bay for an existing installation.
    // This order is the on-disk format, independent of the gallery order.
    static readonly string[] edgeNames={"bay","peek","moon","cat","rail","arcade","shelf","rocket"};
    [DataMember(EmitDefaultValue=false)] public int edgeStyle;
    [DataMember(EmitDefaultValue=false)] public bool edgeOff;
    [DataMember(EmitDefaultValue=false)] public bool edgeLeft;
    [DataMember(EmitDefaultValue=false)] public int edgeOffset;
    public string EdgeKey {get{return edgeNames[edgeStyle];}}
    public static int StyleIndex(string key){return Array.IndexOf(edgeNames,key);}
    void NormalizeEdge(){
        if(edgeStyle<0||edgeStyle>=edgeNames.Length)edgeStyle=0;
        if(edgeOffset < -5000||edgeOffset>5000)edgeOffset=0;
    }

    public Rectangle Box {get{return new Rectangle(x,y,width,height);}}
    public void Remember(Rectangle box,Rectangle work,int monitorDpi) {
        x=box.X;y=box.Y;width=box.Width;height=box.Height;
        workLeft=work.Left;workTop=work.Top;dpi=monitorDpi;
    }
    public bool Valid(){
        return version==1&&dpi>=48&&dpi<=960&&x>=-200000&&x<=200000&&y>=-200000&&y<=200000
            &&workLeft>=-200000&&workLeft<=200000&&workTop>=-200000&&workTop<=200000
            &&((width==0&&height==0&&!floating)||(width>0&&width<=65535&&height>0&&height<=65535));
    }
    public static WindowSettings Read(string file,out bool ok) {
        ok=true;
        if(!File.Exists(file))return new WindowSettings();
        try{
            FileInfo entry=new FileInfo(file);
            if(entry.Length>4096||(entry.Attributes&FileAttributes.ReparsePoint)!=0)throw new InvalidDataException();
            using(var input=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read)){
                var settings=(WindowSettings)new DataContractJsonSerializer(typeof(WindowSettings)).ReadObject(input);
                if(settings!=null&&settings.Valid()){settings.NormalizeEdge();return settings;}
            }
        }catch(Exception){/* Ignore a broken, missing or inaccessible preference file. */}
        ok=false;
        return new WindowSettings();
    }
    public bool Save(string file){
        if(!Valid())return false;
        NormalizeEdge();
        string tmp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
        bool created=false;
        try{
            if(File.Exists(file)&&(File.GetAttributes(file)&FileAttributes.ReparsePoint)!=0)return false;
            using(var output=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                created=true;
                new DataContractJsonSerializer(typeof(WindowSettings)).WriteObject(output,this);
                output.Flush(true);
            }
            if(File.Exists(file))File.Replace(tmp,file,null);
            else File.Move(tmp,file);
            created=false;return true;
        }catch(Exception){return false;}
        finally{if(created)try{File.Delete(tmp);}catch(IOException){}catch(UnauthorizedAccessException){}}
    }
}
[Flags]
internal enum DragEdge {None=0,Left=1,Right=2,Top=4,Bottom=8,Move=16}
internal static class FloatingGeometry {
    public static int Px(int units,int dpi){return (int)Math.Round(units*dpi/96.0);}
    static int Bound(int v,int min,int max){return Math.Max(min,Math.Min(max,v));}
    public static Rectangle Fit(Rectangle value,Rectangle work,int dpi){
        int w=Math.Min(work.Width,Math.Max(Px(336,dpi),value.Width));
        int h=Math.Min(work.Height,Math.Max(Px(310,dpi),value.Height));
        return new Rectangle(Bound(value.X,work.Left,work.Right-w),Bound(value.Y,work.Top,work.Bottom-h),w,h);
    }
    public static Rectangle Restore(WindowSettings pref,Rectangle work,int dpi,Rectangle from){
        if(pref.width<=0){
            var start=from.Width>0?from:new Rectangle(work.Right-Px(422,dpi),work.Top+Px(48,dpi),Px(404,dpi),Px(780,dpi));
            return Fit(start,work,dpi);
        }
        double factor=dpi/(double)pref.dpi;
        var scaled=new Rectangle(work.X+(int)Math.Round((pref.x-pref.workLeft)*factor),
            work.Y+(int)Math.Round((pref.y-pref.workTop)*factor),
            (int)Math.Round(pref.width*factor),(int)Math.Round(pref.height*factor));
        return Fit(scaled,work,dpi);
    }
    public static Rectangle RestoreTab(WindowSettings pref,Rectangle work,int dpi){
        // A folded tab can sit near the far corner. Its expanded size can extend
        // onto another monitor and must not decide which monitor owns the tab.
        double ratio=dpi/(double)pref.dpi;
        return Compact(new Rectangle(work.X+(int)Math.Round((pref.x-pref.workLeft)*ratio),
            work.Y+(int)Math.Round((pref.y-pref.workTop)*ratio),0,0),work,dpi);
    }
    public static Rectangle Compact(Rectangle expanded,Rectangle work,int dpi){
        int side=Math.Min(Math.Min(work.Width,work.Height),Px(AgentOrb.Side,dpi));
        return new Rectangle(Bound(expanded.X,work.Left,work.Right-side),Bound(expanded.Y,work.Top,work.Bottom-side),side,side);
    }
    // Store the height as a fraction of usable travel, so monitor changes,
    // taskbar moves and different artwork heights can never strand the tab.
    public static Rectangle Docked(Rectangle work,int dpi,WindowSettings settings){
        var logical=EdgeArt.Logical(settings.EdgeKey);
        int w=Math.Min(work.Width,Px(logical.Width,dpi)),h=Math.Min(work.Height,Px(logical.Height,dpi));
        int y=(int)Math.Round((work.Height-h)*((settings.edgeOffset+5000)/10000.0));
        return new Rectangle(settings.edgeLeft?work.Left:work.Right-w,work.Top+y,w,h);
    }
    public static void RememberEdge(WindowSettings settings,Point mouse,Rectangle original,Point grip,Rectangle work,int dpi){
        settings.edgeLeft=mouse.X<work.X+work.Width/2;
        int h=Docked(work,dpi,settings).Height,travel=work.Height-h;
        int y=mouse.Y-work.Top-GrabOffset(grip.Y-original.Top,original.Height,h);
        settings.edgeOffset=travel<=0?0:(int)Math.Round(10000.0*Bound(y,0,travel)/travel)-5000;
    }
    public static int GrabOffset(int distance,int original,int target){
        return (int)Math.Round(Bound(distance,0,original)*target/(double)Math.Max(1,original));
    }
    public static Rectangle OpenInward(Rectangle expanded,Rectangle work,int dpi,WindowSettings settings){
        var tab=Docked(work,dpi,settings);
        int gap=Px(8,dpi);
        expanded.X=settings.edgeLeft?work.Left+gap:work.Right-gap-expanded.Width;
        expanded.Y=tab.Y+(tab.Height-expanded.Height)/2;
        return Fit(expanded,work,dpi);
    }
    public static DragEdge Hit(Point p,Size size,int dpi){
        int edge=Px(6,dpi),corner=Px(15,dpi);
        if(p.X>=edge&&p.X<size.Width-edge&&p.Y>=edge&&p.Y<size.Height-edge)return DragEdge.None;
        DragEdge result=DragEdge.None;
        if(p.X<corner)result|=DragEdge.Left;else if(p.X>=size.Width-corner)result|=DragEdge.Right;
        if(p.Y<corner)result|=DragEdge.Top;else if(p.Y>=size.Height-corner)result|=DragEdge.Bottom;
        return result;
    }
    public static Rectangle Drag(Rectangle box,Point start,Point mouse,DragEdge edge,Rectangle work,int oldDpi,int dpi){
        if(edge==DragEdge.Move){
            double ratio=dpi/(double)oldDpi;
            return Fit(new Rectangle(mouse.X-(int)Math.Round((start.X-box.X)*ratio),mouse.Y-(int)Math.Round((start.Y-box.Y)*ratio),
                (int)Math.Round(box.Width*ratio),(int)Math.Round(box.Height*ratio)),work,dpi);
        }
        int dx=mouse.X-start.X,dy=mouse.Y-start.Y;
        int l=box.Left,t=box.Top,r=box.Right,b=box.Bottom;
        int minW=Math.Min(work.Width,Px(336,dpi)),minH=Math.Min(work.Height,Px(310,dpi));
        if((edge&DragEdge.Left)!=0)l=Bound(l+dx,work.Left,r-minW);
        if((edge&DragEdge.Right)!=0)r=Bound(r+dx,l+minW,work.Right);
        if((edge&DragEdge.Top)!=0)t=Bound(t+dy,work.Top,b-minH);
        if((edge&DragEdge.Bottom)!=0)b=Bound(b+dy,t+minH,work.Bottom);
        return Fit(Rectangle.FromLTRB(l,t,r,b),work,dpi);
    }
}
}
