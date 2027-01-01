using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Globalization;
using System.Text.RegularExpressions;

namespace PixelOffice {
// All shapes share a 60-DIP canvas. The terminal occupies 56 DIPs, leaving
// room for the two badges without clipping either one at a monitor edge.
internal static class AgentOrb {
    public const int Side=60;
    static readonly RectangleF Body=new RectangleF(3,1,56,56);
    static readonly RectangleF Status=new RectangleF(41,39.75f,18.75f,18.75f);
    static readonly Color Border=Rgb(0x08152A);
    static Color Rgb(int rgb){return Color.FromArgb(unchecked((int)0xff000000)|rgb);}
    public static string Label(int n){return n<0?"–":n>99?"99+":n.ToString(CultureInfo.InvariantCulture);}
    public static int Layout(int n){return n>99?3:n>=10?2:1;}
    static RectangleF Plate(int n){
        float w=n>99?39.5f:n>=10?36:32;
        return new RectangleF(.25f,40,w,19.5f);
    }
    static GraphicsPath Capsule(RectangleF rect){
        var shape=new GraphicsPath();
        shape.AddArc(rect.X,rect.Y,rect.Height,rect.Height,90,180);
        shape.AddArc(rect.Right-rect.Height,rect.Y,rect.Height,rect.Height,270,180);
        shape.CloseFigure();return shape;
    }
    // Use one union for painting and for the actual Win32 hit-test region.
    // Transparent corners do not block clicks on the window behind the orb.
    public static Region Outline(Size size,int n){
        using(var shape=Capsule(Plate(n)))
        using(var scale=new Matrix(size.Width/(float)Side,0,0,size.Height/(float)Side,0,0)){
            shape.FillMode=FillMode.Winding;
            shape.AddEllipse(Body);shape.AddEllipse(Status);shape.Transform(scale);
            return new Region(shape);
        }
    }
    static void Box(Graphics g,Color color,int x,int y,int w,int h){
        using(var b=new SolidBrush(color))g.FillRectangle(b,x,y,w,h);
    }
    static void Box(Graphics g,int rgb,int x,int y,int w,int h){Box(g,Rgb(rgb),x,y,w,h);}
    static void Disc(Graphics g,Color color,RectangleF r){
        using(var b=new SolidBrush(color))g.FillEllipse(b,r);
    }
    static void Spark(Graphics g,int x,int y,int r){
        Box(g,0xF3FFF0,x-1,y-r,2,r*2);
        Box(g,0xF3FFF0,x-r,y-1,r*2,2);
    }
    static Color Hue(string kind){
        switch(kind){
            case "work":return Rgb(0x58efd0);
            case "wait":return Rgb(0xffca64);
            case "done":return Rgb(0x8fc3ff);
            case "stop":return Rgb(0xff827f);
            default:return Rgb(0xb8c3da);
        }
    }
    static void Screen(Graphics g,string kind,bool blink){
        var save=g.Save();
        g.TranslateTransform(Body.X,Body.Y);g.ScaleTransform(Body.Width/64,Body.Height/64);
        Disc(g,Border,new RectangleF(0,0,64,64));
        using(var rim=new LinearGradientBrush(new RectangleF(2,2,60,60),Rgb(0xCAFFF2),Rgb(0x246083),73f)){
            rim.InterpolationColors=new ColorBlend{Colors=new[]{Rgb(0xCAFFF2),Rgb(0x51C9C8),Rgb(0x246083)},Positions=new[]{0f,.42f,1f}};
            g.FillEllipse(rim,2,2,60,60);
        }
        using(var glass=new LinearGradientBrush(new RectangleF(4,4,56,56),Rgb(0x39526D),Rgb(0x0b192d),76f))
            g.FillEllipse(glass,4.7f,4.7f,54.6f,54.6f);
        using(var shine=new Pen(Rgb(0xE8FFFD),1.25f))g.DrawArc(shine,3,3,58,58,219,48);
        // Draw in integer pixel-art coordinates, keeping all facial detail
        // separate from the numeric plate and the primary task indicator.
        g.SmoothingMode=SmoothingMode.None;g.PixelOffsetMode=PixelOffsetMode.Half;
        Box(g,0x061126,13,16,38,27);Box(g,0x061126,16,14,32,31);
        Box(g,0x061126,24,43,16,6);Box(g,0x061126,12,49,40,5);
        Box(g,0x5ccdbf,15,17,34,24);Box(g,0x5ccdbf,17,15,30,28);
        Box(g,0xbaffdf,17,15,29,2);Box(g,0xbaffdf,15,17,2,23);
        Box(g,0xf0ffe8,17,15,14,2);Box(g,0xf0ffe8,15,17,2,6);
        Box(g,0x2a8899,47,17,2,24);Box(g,0x2a8899,17,41,30,2);
        Box(g,0x91efcd,19,17,26,2);Box(g,0x91efcd,17,19,2,21);Box(g,0x91efcd,19,39,26,2);
        Box(g,0x082338,19,19,26,20);Box(g,0x124559,21,21,22,3);Box(g,0x124559,21,24,2,2);
        Color light=Hue(kind);
        foreach(int x in new[]{22,37}){
            if(blink||kind=="idle")Box(g,light,x,32,6,2);
            else if(kind=="done"){
                Box(g,light,x,28,5,3);Box(g,light,x-1,30,3,3);Box(g,light,x+3,30,3,3);
            }else if(kind=="stop"){
                Box(g,light,x-1,27,2,2);Box(g,light,x+3,27,2,2);Box(g,light,x+1,29,2,2);
                Box(g,light,x-1,31,2,2);Box(g,light,x+3,31,2,2);
            }else Box(g,light,x,27,5,7);
        }
        if(kind=="work"||kind=="done"){
            Box(g,light,28,35,2,3);Box(g,light,34,35,2,3);Box(g,light,30,37,4,2);
        }else Box(g,light,29,36,6,2);
        Box(g,0xf4a699,21,35,4,2);Box(g,0xf4a699,39,35,4,2);
        Box(g,0x327797,26,43,12,4);Box(g,0x70bdda,28,45,8,2);
        Box(g,0xa0efe5,16,47,32,3);Box(g,0xa0efe5,14,49,36,3);
        Box(g,0x448ea8,14,51,36,2);Box(g,0x205375,18,48,19,2);Box(g,0xffb664,42,48,4,2);
        Spark(g,11,23,3);Spark(g,50,12,blink?2:4);
        g.Restore(save);
    }
    internal static void Letter(Graphics g,string text,RectangleF rect,Color color){
        using(var shape=new GraphicsPath())
        using(var font=new FontFamily("Segoe UI"))
        using(var brush=new SolidBrush(color)){
            shape.AddString(text,font,(int)FontStyle.Bold,32,PointF.Empty,StringFormat.GenericTypographic);
            var bounds=shape.GetBounds();
            if(bounds.Width<=0||bounds.Height<=0)return;
            float k=Math.Min(rect.Width/bounds.Width,rect.Height/bounds.Height);
            float dx=rect.X+(rect.Width-bounds.Width*k)/2-bounds.X*k;
            float dy=rect.Y+(rect.Height-bounds.Height*k)/2-bounds.Y*k;
            using(var m=new Matrix(k,0,0,k,dx,dy)){shape.Transform(m);}
            g.FillPath(brush,shape);
        }
    }
    static void Team(Graphics g,int n){
        var p=Plate(n);
        using(var outer=Capsule(p))using(var b=new SolidBrush(Border))g.FillPath(b,outer);
        p.Inflate(-1.55f,-1.55f);
        using(var gradient=new LinearGradientBrush(p,Rgb(0xFFF0A6),Rgb(0xFFB938),90f))
        using(var inner=Capsule(p))g.FillPath(gradient,inner);
        using(var shine=new Pen(Rgb(0xFFF5C6),.85f))g.DrawLine(shine,10,42.16f,p.Right-8,42.16f);
        Color ink=Rgb(0x332004);
        var save=g.Save();
        g.TranslateTransform(n<10?6.0f:4.7f,45.25f);g.ScaleTransform(.625f,.625f);
        g.SmoothingMode=SmoothingMode.None;g.PixelOffsetMode=PixelOffsetMode.Half;
        // Two pixel silhouettes. Keep the rear figure a warmer, lighter shade.
        Box(g,0x785019,11,2,5,5);Box(g,0x785019,11,8,5,2);Box(g,0x785019,13,10,5,4);
        Box(g,ink,3,1,5,6);Box(g,ink,2,2,7,4);
        Box(g,ink,2,8,7,6);Box(g,ink,1,9,10,5);Box(g,ink,0,11,12,3);
        g.Restore(save);
        float left=n<10?18.7f:16.7f;
        Letter(g,Label(n),new RectangleF(left,44.35f,p.Right-left-3.45f,10.65f),ink);
    }
    static void Indicator(Graphics g,string kind){
        var box=Status;Disc(g,Border,box);box.Inflate(-1.55f,-1.55f);Disc(g,Hue(kind),box);
        Color ink=Rgb(kind=="work"?0x073E41:kind=="wait"?0x643103:kind=="stop"?0x650D25:0x112E55);
        var save=g.Save();g.TranslateTransform(Status.X+Status.Width*.5f,Status.Y+Status.Height*.5f);
        using(var pen=new Pen(ink,1.94f){StartCap=LineCap.Round,EndCap=LineCap.Round,LineJoin=LineJoin.Round}){
            switch(kind){
                case "work":
                    g.DrawLine(pen,-4.6f,-.8f,-4.6f,1);g.DrawLine(pen,-1.55f,-3,-1.55f,3);
                    g.DrawLine(pen,1.55f,-4,1.55f,4);g.DrawLine(pen,4.6f,-1.4f,4.6f,1.4f);break;
                case "wait":
                    pen.Width=2.25f;g.DrawLine(pen,0,-4,0,.8f);Disc(g,ink,new RectangleF(-1.25f,2.75f,2.5f,2.5f));break;
                case "done":
                    g.DrawLines(pen,new[]{new PointF(-4,0),new PointF(-1.45f,2.8f),new PointF(4,-3)});break;
                case "stop":
                    g.DrawLine(pen,-3.1f,-3.1f,3.1f,3.1f);g.DrawLine(pen,-3.1f,3.1f,3.1f,-3.1f);break;
                case "idle":
                    Disc(g,ink,new RectangleF(-4.5f,-4.5f,9,9));
                    Disc(g,Hue(kind),new RectangleF(-1.9f,-5.3f,8,8));break;
                default:
                    Letter(g,"?",new RectangleF(-3.5f,-5,7,10),ink);break;
            }
        }
        g.Restore(save);
    }
    public static void Paint(Graphics g,Size size,string kind,int n,bool blink,bool focus){
        if(size.Width<1||size.Height<1)return;
        var save=g.Save();
        g.ScaleTransform(size.Width/(float)Side,size.Height/(float)Side);
        g.SmoothingMode=SmoothingMode.AntiAlias;
        Screen(g,kind,blink);
        if(focus)using(var p=new Pen(Color.White,1.5f))g.DrawEllipse(p,5,3,52,52);
        Team(g,n);Indicator(g,kind);
        g.Restore(save);
    }
}

internal sealed partial class DockForm {
    static readonly Regex OrbFrame=new Regex(@"\Aorb ([0-9]{1,10}) (work|wait|done|stop|idle|unknown) (\?|[0-9]{1,6})\z");
    DateTime lastBall=DateTime.MinValue;
    Size cutoutSize;
    int cutoutDigits;
    string cutoutStyle;
    bool cutoutLeft;
    void UpdateBallRegion(){
        if(!open.Orb){
            if(Region!=null)Region=null;
            cutoutSize=Size.Empty;cutoutStyle=null;cutoutDigits=0;return;
        }
        int digits=open.EdgeKey==null?AgentOrb.Layout(open.Agents):0;
        if(ClientSize==cutoutSize&&cutoutDigits==digits&&cutoutStyle==open.EdgeKey&&
           cutoutLeft==open.EdgeLeft&&Region!=null)return;
        cutoutSize=ClientSize;cutoutDigits=digits;cutoutStyle=open.EdgeKey;cutoutLeft=open.EdgeLeft;
        Region=cutoutStyle==null?AgentOrb.Outline(cutoutSize,open.Agents):
            EdgeArt.Outline(cutoutSize,cutoutStyle,cutoutLeft);
    }
    void SetBallHint(){
        string status;
        switch(open.TaskKind){
            case "work":status="主任务进行中";break;
            case "wait":status="主任务待确认";break;
            case "done":status="主任务已完成";break;
            case "stop":status="主任务已中断";break;
            case "idle":status="空闲";break;
            default:status="状态暂不可用";break;
        }
        var count=open.Agents<0?"活跃子智能体数量暂不可用":"活跃子智能体 "+open.Agents+" 个（不含主管）";
        string text="当前对话 · "+status+"，"+count;
        open.AccessibleName="像素办公室，"+text;
        open.AccessibleDescription=!floating?"跟随 Codex，单击展开像素办公室":
            prefs.edgeOff?"单击展开，拖动移动悬浮球":
            "贴在屏幕"+(prefs.edgeLeft?"左":"右")+"侧，单击展开，拖动后就近贴边";
        tips.SetToolTip(open,text+Environment.NewLine+open.AccessibleDescription);
    }
    void UpdateBall(string kind,int count){
        if(open.TaskKind==kind&&open.Agents==count)return;
        open.TaskKind=kind;open.Agents=count;open.Blink=false;
        SetBallHint();UpdateBallRegion();open.Invalidate();
    }
    void ResetBall(){
        lastBall=DateTime.MinValue;UpdateBall("unknown",-1);
    }
    void ReadBall(string line){
        if(!manualFold||state!="collapsed")return;
        Match m=OrbFrame.Match(line);
        if(!m.Success||m.Groups[1].Value!=generation)return;
        lastBall=DateTime.UtcNow;
        string count=m.Groups[3].Value;
        UpdateBall(m.Groups[2].Value,count=="?"?-1:int.Parse(count,CultureInfo.InvariantCulture));
    }
    void TickBall(DateTime now){
        if(!manualFold||state!="collapsed")return;
        if(lastBall!=DateTime.MinValue&&(now<lastBall||(now-lastBall).TotalSeconds>7))ResetBall();
        bool blink=(open.TaskKind=="work"||open.TaskKind=="wait")&&
                   (now.Ticks/TimeSpan.TicksPerMillisecond)%5920<160;
        if(open.Blink!=blink){open.Blink=blink;open.Invalidate();}
    }
}
}
