using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Collections.Generic;
using System.Globalization;
using System.Windows.Forms;

namespace PixelOffice {
// The host keeps only the current paint settings. The page owns preview, cancel and persistence.
internal sealed class BarAppearance {
    internal sealed class Palette {
        internal readonly Color Base,Aura,Ink,Sub,Hi,Hi2,On,Face,Low,Rim,Shade;
        static Color Rgb(int rgb){return Color.FromArgb(-16777216|rgb);}
        public Palette(int bg,int aura,int ink,int sub,int hi,int hi2,int on,int face,int low,int rim,int shade){
            Base=Rgb(bg);Aura=Rgb(aura);Ink=Rgb(ink);Sub=Rgb(sub);Hi=Rgb(hi);Hi2=Rgb(hi2);
            On=Rgb(on);Face=Rgb(face);Low=Rgb(low);Rim=Rgb(rim);Shade=Rgb(shade);
        }
    }
    // Match the web palettes. Never accept CSS, colour values, paths or commands from a message.
    static readonly Dictionary<string,Palette> palettes=new Dictionary<string,Palette>(StringComparer.Ordinal){
        {"aurora",new Palette(0x0c2240,0x13737f,0xf0fbff,0xc0d9eb,0x69fbe0,0x3ed9cd,0x052d3e,0x2b526f,0x1c3b5d,0x5a8aa3,0x061935)},
        {"orbit",new Palette(0x241e50,0x564197,0xfffaff,0xdbd6f5,0xe7ccff,0xbeafff,0x342361,0x63539b,0x423773,0xa492dd,0x190e40)},
        {"arcade",new Palette(0x282153,0x8751ac,0xfffbdd,0xe1d9ff,0xffdc69,0xffb63d,0x3a2141,0x6959a5,0x524184,0xa797d9,0x160f39)},
        {"blueprint",new Palette(0xd9eafc,0xf0faff,0x132e58,0x395e8b,0x2568f4,0x114dcb,0xffffff,0xffffff,0xe1efff,0x82a9df,0x82a5cb)},
        {"alloy",new Palette(0x1c293b,0x44566a,0xf4f8ff,0xc3d2dd,0xffce5d,0xff9819,0x34220b,0x4d5f74,0x304257,0x8999a9,0x0d1623)},
        {"mint",new Palette(0xb8e3db,0xeaffec,0x103f49,0x36606a,0x097d76,0x055b64,0xffffff,0xfafff8,0xe6fff6,0x6db6ae,0x72b1ab)},
        {"neon",new Palette(0x1b1945,0x692b87,0xfff5ff,0xe8cef7,0xffadd7,0xff72b1,0x38123b,0x492b75,0x2c214d,0xaa6cd6,0x180d33)},
        {"amber",new Palette(0xe9ddc4,0xfbecd5,0x3d312f,0x695440,0xc24417,0x9f330f,0xfff9ea,0xfffdf0,0xf5e7cc,0xb59c7a,0xab8e70)}
    };
    internal readonly string Keys,Back;
    internal readonly int Depth,Strength;
    internal readonly Palette Colors;
    internal bool Classic {get{return Back=="classic";}}
    internal static readonly BarAppearance Default=new BarAppearance("alloy","alloy",100,100);
    BarAppearance(string keys,string back,int depth,int strength){
        Keys=keys;Back=back;Depth=depth;Strength=strength;
        if(!Classic)Colors=palettes[back];
    }
    static bool Amount(string s,int max,out int result){
        result=0;
        if(s.Length==0||s.Length>3||(s.Length>1&&s[0]=='0'))return false;
        foreach(char c in s)if(c<'0'||c>'9')return false;
        return int.TryParse(s,NumberStyles.None,CultureInfo.InvariantCulture,out result)&&result<=max;
    }
    internal static BarAppearance Parse(string message){
        if(message==null||message.Length>40)return null;
        string[] s=message.Split(' ');
        int depth,strength;
        if(s.Length!=5||s[0]!="appearance"||!Amount(s[3],140,out depth)||!Amount(s[4],125,out strength))return null;
        if(!(s[1]=="classic"&&s[2]=="classic")&&!(palettes.ContainsKey(s[1])&&palettes.ContainsKey(s[2])))return null;
        return new BarAppearance(s[1],s[2],depth,strength);
    }
    static Color Blend(Color a,Color b,int percent){
        int k=100-percent;
        return Color.FromArgb((a.R*k+b.R*percent)/100,(a.G*k+b.G*percent)/100,(a.B*k+b.B*percent)/100);
    }
    // Draw through the gaps and clipped corners in one coordinate system.
    internal void PaintRail(Graphics g,Size rail,Point offset,float unit){
        if(rail.Width<1||rail.Height<1)return;
        var state=g.Save();
        g.TranslateTransform(-offset.X,-offset.Y);
        g.ScaleTransform(unit,unit);
        float w=rail.Width/unit,h=rail.Height/unit,cx=w*.54f,cy=h*.5f;
        var rect=new RectangleF(-1,-1,w+2,h+2);
        using(var brush=new LinearGradientBrush(rect,Blend(Colors.Base,Colors.Aura,Strength*3/5),Colors.Base,90f))
            g.FillRectangle(brush,rect);
        if(Strength>0){
            g.SmoothingMode=SmoothingMode.AntiAlias;
            using(var line=new Pen(Color.FromArgb(Strength*2/5,Colors.Ink),.8f))
            using(var dot=new SolidBrush(Color.FromArgb(Strength,Colors.Hi))){
                switch(Back){
                    case "alloy":
                        for(float x=-h;x<w;x+=8)g.DrawLine(line,x,0,x-h*.7f,h);
                        g.DrawEllipse(line,cx-23,cy-22,44,44);
                        break;
                    case "orbit":case "neon":
                        g.DrawArc(line,cx-65,-4,136,35,15,174);
                        g.DrawArc(line,cx-49,-2,125,43,170,160);
                        for(int x=5;x<w;x+=17)g.FillEllipse(dot,x,(x*23)%33,1.7f,1.7f);
                        break;
                    case "arcade":case "mint":
                        for(int x=4;x<w;x+=12)for(int y=3;y<h;y+=10)
                            g.FillRectangle(dot,x,y,1.5f,1.5f);
                        break;
                    case "amber":
                        for(int y=0;y<3;y++)g.DrawLine(line,0,cy-4+4*y,w,cy-4+4*y);
                        break;
                    case "blueprint":
                        for(int x=4;x<w;x+=12)g.DrawLine(line,x,0,x,h);
                        for(int y=4;y<h;y+=12)g.DrawLine(line,0,y,w,y);
                        break;
                    case "aurora":
                        for(int d=-4;d<9;d+=6){
                            g.DrawLines(line,new[]{new PointF(cx-65,d+23),new PointF(cx-7,d+23),
                                new PointF(cx+5,d+11),new PointF(cx+29,d+11)});
                            g.FillEllipse(dot,cx+27,d+9,4,4);
                        }
                        break;
                }
            }
        }
        g.Restore(state);
    }
    GraphicsPath Surface(float x,float y,float w,float h,float unit){
        var path=new GraphicsPath();
        float r=x+w,b=y+h;
        if(Keys=="alloy"){
            float cut=Math.Min(5*unit,h/3);
            path.AddPolygon(new[]{new PointF(x+cut,y),new PointF(r,y),new PointF(r,b-cut),
                new PointF(r-cut,b),new PointF(x,b),new PointF(x,y+cut)});
        }else{
            float radius=Keys=="orbit"?30:Keys=="mint"?13:Keys=="aurora"?9:Keys=="arcade"?2:Keys=="amber"?5:7;
            float d=Math.Min(Math.Min(w,h),radius*unit*2);
            path.AddArc(x,y,d,d,180,90);path.AddArc(r-d,y,d,d,270,90);
            path.AddArc(r-d,b-d,d,d,0,90);path.AddArc(x,b-d,d,d,90,90);path.CloseFigure();
        }
        return path;
    }
    internal Rectangle Cap(Graphics g,Size size,float unit,bool selected,bool hot,bool down,bool focused){
        var a=Colors;
        var face=selected?a.Hi:a.Face;
        var low=selected?a.Hi2:a.Low;
        var rim=selected?Blend(a.On,a.Hi,80):a.Rim;
        var under=selected?Blend(a.Shade,a.Hi2,48):a.Shade;
        if(Keys=="arcade"){rim=Blend(a.Shade,Color.Black,30);low=face;}
        if(Keys=="neon")rim=selected?Blend(a.Hi,Color.White,50):a.Rim;
        if(hot||focused)rim=selected?a.On:a.Ink;
        if(hot)face=Blend(face,a.Ink,12);
        if(down){face=Blend(low,under,28);low=face;}
        float travel=Keys=="arcade"||Keys=="amber"||Keys=="mint"?4:Keys=="alloy"||Keys=="aurora"?3:2;
        int lift=(int)Math.Round(unit*travel*Depth/100);
        int rise=down?Math.Max(1,lift):0;
        float pad=unit,w=size.Width-2*pad,h=size.Height-2*pad-Math.Max(lift,rise);
        var text=new Rectangle(0,rise,size.Width,Math.Max(1,size.Height-Math.Max(lift,rise)));
        if(w<2||h<2)return text;
        var state=g.Save();
        g.SmoothingMode=SmoothingMode.AntiAlias;
        if(lift>0&&!down){
            using(var basePath=Surface(pad,pad+lift,w,h,unit))
            using(var brush=new SolidBrush(under))g.FillPath(brush,basePath);
        }
        using(var path=Surface(pad,pad+rise,w,h,unit)){
            using(var brush=new LinearGradientBrush(new RectangleF(pad,pad+rise,w,h),face,low,90f)){
                if(Keys=="alloy"&&!selected&&!down){
                    brush.InterpolationColors=new ColorBlend(4){
                        Colors=new[]{face,Blend(face,low,29),low,low},Positions=new[]{0f,.49f,.51f,1f}};
                }
                g.FillPath(brush,path);
            }
            var clip=g.Save();g.SetClip(path,CombineMode.Intersect);
            using(var glint=new SolidBrush(Color.FromArgb(down?20:86,Color.White)))
                g.FillRectangle(glint,pad,pad+rise,w,2*unit);
            if(selected&&Keys=="alloy"){
                using(var stripe=new Pen(Color.FromArgb(61,Color.White),2.4f*unit))
                    for(int k=0;k<3;k++)g.DrawLine(stripe,w+(k*5-10)*unit,0,w+(k*5-19)*unit,h+rise);
            }
            g.Restore(clip);
            using(var pen=new Pen(rim,(Keys=="arcade"||focused?1.7f:1f)*unit))g.DrawPath(pen,path);
        }
        g.Restore(state);
        return text;
    }
}

internal enum BarGlyph {Follow,Float,Wide,Pin,Fold}
internal sealed class BarButton:Button {
    bool hot,down,selected;
    internal BarAppearance Look=BarAppearance.Default;
    internal BarGlyph Glyph;
    internal bool ShowGlyph;
    public bool Orb, Blink;
    public string EdgeKey;
    public bool EdgeLeft;
    public string TaskKind="unknown";
    public int Agents=-1;
    public bool Selected{
        get{return selected;}
        set{if(value!=selected){selected=value;Invalidate();}}
    }
    public BarButton(){
        FlatStyle=FlatStyle.Flat;FlatAppearance.BorderSize=0;
        Cursor=Cursors.Hand;Margin=Padding.Empty;Padding=Padding.Empty;
        UseVisualStyleBackColor=false;
        SetStyle(ControlStyles.UserPaint|ControlStyles.AllPaintingInWmPaint|ControlStyles.OptimizedDoubleBuffer,true);
    }
    protected override void OnMouseEnter(EventArgs e){hot=true;Invalidate();base.OnMouseEnter(e);}
    protected override void OnMouseLeave(EventArgs e){hot=down=false;Invalidate();base.OnMouseLeave(e);}
    protected override void OnMouseDown(MouseEventArgs e){down=true;Invalidate();base.OnMouseDown(e);}
    protected override void OnMouseUp(MouseEventArgs e){down=false;Invalidate();base.OnMouseUp(e);}
    protected override void OnMouseCaptureChanged(EventArgs e){down=false;Invalidate();base.OnMouseCaptureChanged(e);}
    protected override void OnGotFocus(EventArgs e){Invalidate();base.OnGotFocus(e);}
    protected override void OnLostFocus(EventArgs e){Invalidate();base.OnLostFocus(e);}
    protected override void OnTextChanged(EventArgs e){Invalidate();base.OnTextChanged(e);}
    void DrawGlyph(Graphics g,Color ink,int x,int y,int side){
        var state=g.Save();
        g.SmoothingMode=SmoothingMode.AntiAlias;
        g.TranslateTransform(x,y);g.ScaleTransform(side/24f,side/24f);
        using(var p=new Pen(ink,2f)){
            p.StartCap=p.EndCap=LineCap.Round;p.LineJoin=LineJoin.Round;
            switch(Glyph){
                case BarGlyph.Follow:
                    g.DrawRectangle(p,3,4,18,16);g.DrawLine(p,15,4,15,20);
                    g.DrawLine(p,6,12,12,12);g.DrawLines(p,new[]{new Point(9,9),new Point(12,12),new Point(9,15)});
                    break;
                case BarGlyph.Float:
                    g.DrawRectangle(p,3,3,12,11);g.DrawLine(p,7,7,11,7);
                    g.DrawLines(p,new[]{new Point(9,17),new Point(9,21),new Point(21,21),new Point(21,9),new Point(18,9)});
                    break;
                case BarGlyph.Wide:
                    g.DrawLine(p,2,5,2,19);g.DrawLine(p,22,5,22,19);g.DrawLine(p,6,12,18,12);
                    for(int i=-1;i<=1;i+=2){
                        g.DrawLine(p,6,12,9,12+i*3);g.DrawLine(p,18,12,15,12+i*3);
                    }
                    break;
                case BarGlyph.Pin:
                    g.DrawLine(p,6,4,18,4);g.DrawLine(p,12,15,12,21);
                    g.DrawLines(p,new[]{new Point(8,4),new Point(8,10),new Point(5,15),new Point(19,15),new Point(16,10),new Point(16,4)});
                    break;
                case BarGlyph.Fold:
                    g.DrawLine(p,4,4,10,10);g.DrawLine(p,14,14,20,20);
                    g.DrawLines(p,new[]{new Point(4,10),new Point(10,10),new Point(10,4)});
                    g.DrawLines(p,new[]{new Point(14,20),new Point(14,14),new Point(20,14)});
                    break;
            }
        }
        g.Restore(state);
    }
    protected override void OnPaint(PaintEventArgs e){
        int w=Width,h=Height;
        if(w<3||h<3)return;
        Graphics g=e.Graphics;
        bool focus=Focused&&ShowFocusCues;
        if(Orb){
            g.Clear(Color.FromArgb(8,21,42));
            if(EdgeKey==null)AgentOrb.Paint(g,ClientSize,TaskKind,Agents,Blink,focus||down);
            else EdgeArt.Paint(g,ClientSize,EdgeKey,EdgeLeft,TaskKind,Agents,Blink,focus||down);
            return;
        }
        float unit=Font.Unit==GraphicsUnit.Pixel?Math.Max(1F,Font.Size/12.5F):1F;
        var flags=TextFormatFlags.NoPrefix|TextFormatFlags.NoPadding|TextFormatFlags.VerticalCenter|
                  TextFormatFlags.HorizontalCenter|TextFormatFlags.PreserveGraphicsClipping|TextFormatFlags.SingleLine;
        if(!Look.Classic){
            Look.PaintRail(g,Parent.ClientSize,Location,unit);
            var bounds=Look.Cap(g,ClientSize,unit,selected,hot,down,focus);
            Color text=selected?Look.Colors.On:Look.Colors.Ink;
            if(ShowGlyph){
                int label=TextRenderer.MeasureText(g,Text,Font,ClientSize,TextFormatFlags.NoPadding|TextFormatFlags.SingleLine).Width;
                int side=(int)Math.Round(14*unit),gap=(int)Math.Round(3*unit);
                int left=(w-label-side-gap)/2;
                DrawGlyph(g,text,left,bounds.Top+(bounds.Height-side)/2,side);
                bounds.X+=side+gap;bounds.Width-=side+gap;
            }
            TextRenderer.DrawText(g,Text,Font,bounds,text,flags);
            return;
        }
        g.Clear(BackColor);
        Color accent=Color.FromArgb(125,241,211);
        Color ink=selected?accent:(hot?Color.White:ForeColor);
        if(selected||hot||focus||down){
            float d=Math.Min(Math.Min(w-2,h-2),10*unit);
            g.SmoothingMode=SmoothingMode.AntiAlias;
            using(var path=new GraphicsPath()){
                path.AddArc(1,1,d,d,180,90);
                path.AddArc(w-2-d,1,d,d,270,90);
                path.AddArc(w-2-d,h-2-d,d,d,0,90);
                path.AddArc(1,h-2-d,d,d,90,90);path.CloseFigure();
                Color fill=down?Color.FromArgb(49,90,102):selected?Color.FromArgb(25,66,76):Color.FromArgb(35,62,88);
                using(var brush=new SolidBrush(fill))g.FillPath(brush,path);
                if(selected||focus){
                    using(var pen=new Pen(focus?Color.White:Color.FromArgb(53,137,131),unit))g.DrawPath(pen,path);
                }
            }
            g.SmoothingMode=SmoothingMode.None;
        }
        TextRenderer.DrawText(g,Text,Font,ClientRectangle,ink,flags);
    }
    public static void Grip(Graphics g,int cx,int cy,float unit,Color color){
        int size=Math.Max(2,(int)Math.Round(2*unit)),stride=(int)Math.Round(4*unit);
        using(var brush=new SolidBrush(color))
            for(int x=-1;x<=1;x+=2)for(int y=-1;y<=1;y++)
                g.FillRectangle(brush,cx+x*stride/2-size/2,cy+y*stride-size/2,size,size);
    }
}
internal sealed partial class DockForm {
    readonly BarButton followButton=new BarButton(),floatButton=new BarButton(),pinButton=new BarButton();
    readonly BarButton fold=new BarButton(),resize=new BarButton(),open=new BarButton();
    readonly ToolTip tips=new ToolTip {InitialDelay=430,ReshowDelay=150,AutoPopDelay=5200,ShowAlways=true};
    readonly Panel grip=new Panel();
    BarAppearance barLook=BarAppearance.Default;
    bool SetAppearance(string message){
        var next=BarAppearance.Parse(message);
        if(next==null)return false;
        if(barLook.Keys==next.Keys&&barLook.Back==next.Back&&barLook.Depth==next.Depth&&barLook.Strength==next.Strength)
            return true;
        bool changeLayout=barLook.Classic!=next.Classic;
        barLook=next;
        SetRailColors();
        if(changeLayout&&IsHandleCreated)LayoutChildren(manualFold);
        return true;
    }
    void SetRailColors(){
        BackColor=strip.BackColor=grip.BackColor=barLook.Classic?panel:barLook.Colors.Base;
        foreach(var b in new[]{followButton,floatButton,resize,pinButton,fold}){
            b.Look=barLook;b.BackColor=BackColor;b.Invalidate();
        }
        strip.Invalidate();grip.Invalidate();Invalidate();
    }
    int Edge {get{return manualFold?0:Math.Max(1,(int)Math.Round((floating?6:1)*scale));}}
    int Px(int value){return (int)Math.Round(value*scale);}
    bool FitsGlyph(BarButton b){
        int text=TextRenderer.MeasureText(b.Text,b.Font,new Size(5000,5000),TextFormatFlags.NoPadding|TextFormatFlags.SingleLine).Width;
        return text+Px(14)+Px(3)+Px(6)<=b.Width;
    }
    void AddAction(BarButton b,string text,string desc,int order){
        b.Text=text;b.BackColor=panel;b.ForeColor=Color.FromArgb(213,228,248);
        b.TabIndex=order;b.AccessibleName=text.Replace("\n","");b.AccessibleDescription=desc;
        tips.SetToolTip(b,desc);
    }
    void CreateBar(){
        strip.BackColor=panel;strip.TabIndex=0;
        AddAction(followButton,"跟随 Codex","贴在 Codex 右侧，切到其他应用时隐藏",0);
        AddAction(floatButton,"自由悬浮","独立显示，可拖动顶栏、调整边框和切换置顶",1);
        AddAction(resize,"加宽","切换跟随窗口宽度",2);
        AddAction(pinButton,"置顶","将悬浮窗固定在其他窗口上方",2);
        AddAction(fold,"收起","收起为悬浮球，单击可展开",3);
        AddAction(open,"","展开像素办公室",0);
        followButton.Glyph=BarGlyph.Follow;floatButton.Glyph=BarGlyph.Float;
        resize.Glyph=BarGlyph.Wide;pinButton.Glyph=BarGlyph.Pin;fold.Glyph=BarGlyph.Fold;
        strip.Paint+=(s,e)=>{
            if(!barLook.Classic)barLook.PaintRail(e.Graphics,strip.ClientSize,Point.Empty,(float)scale);
        };
        strip.Resize+=(s,e)=>strip.Invalidate(true);
        grip.BackColor=panel;grip.TabStop=false;
        grip.Paint+=(s,e)=>{
            if(!barLook.Classic)barLook.PaintRail(e.Graphics,strip.ClientSize,grip.Location,(float)scale);
            if(!floating||grip.Width<Px(14))return;
            int mid=grip.Width/2,cy=grip.Height/2;
            var ink=barLook.Classic?Color.FromArgb(143,168,193):barLook.Colors.Ink;
            bool label=grip.Width>=Px(64);
            BarButton.Grip(e.Graphics,label?mid-Px(17):mid,cy,(float)scale,ink);
            if(label)TextRenderer.DrawText(e.Graphics,"拖动",Font,new Rectangle(mid-Px(9),0,Px(32),grip.Height),ink,
                TextFormatFlags.VerticalCenter|TextFormatFlags.HorizontalCenter|TextFormatFlags.SingleLine|TextFormatFlags.NoPadding);
        };
        grip.Resize+=(s,e)=>grip.Invalidate();
        BindCaptionDrag(grip);BindCaptionDrag(strip);BindCaptionDrag(open);
        followButton.Click+=(s,e)=>SwitchWindow(false);
        floatButton.Click+=(s,e)=>SwitchWindow(true);
        pinButton.Click+=(s,e)=>SetPin(!prefs.pinned);
        fold.Click+=(s,e)=>SetFold(true);
        open.Click+=(s,e)=>{if(!blockOpen)SetFold(false);};
        resize.Click+=(s,e)=>{if(!floating){large=!large;SetBarState();RefreshFrame(true);SaveWindow();}};
        strip.Controls.AddRange(new Control[]{followButton,floatButton,grip,resize,pinButton,fold});
        Controls.AddRange(new Control[]{hint,strip,open});
        tips.SetToolTip(grip,"拖动顶栏移动窗口，拖动边框或四角缩放");
        FormClosing+=(s,e)=>{
            if(!quitting&&e.CloseReason==CloseReason.UserClosing){
                e.Cancel=true;SetFold(true);
            }
        };
    }
    void SetBarState(){
        SetRailColors();
        followButton.Selected=!floating;floatButton.Selected=floating;
        followButton.AccessibleName=floating?"跟随 Codex":"跟随 Codex，已选中";
        floatButton.AccessibleName=floating?"自由悬浮，已选中":"自由悬浮";
        resize.Visible=!floating;pinButton.Visible=floating;
        resize.Text=large?"还原":"加宽";resize.AccessibleName=resize.Text;
        pinButton.Selected=prefs.pinned;
        pinButton.Text=prefs.pinned?"已置顶":"置顶";pinButton.AccessibleName=pinButton.Text;
        tips.SetToolTip(pinButton,prefs.pinned?"取消置顶，可从任务栏找回窗口":"让办公室保持在其他窗口上方");
        strip.Cursor=grip.Cursor=floating?Cursors.SizeAll:Cursors.Default;
        grip.Visible=floating;
        SetBallHint();
        open.Invalidate();grip.Invalidate();
    }
    void LayoutChildren(bool folded){
        int w=ClientSize.Width,h=ClientSize.Height,edge=Edge;
        int bar=Px(36);
        float wanted=(float)(12.5*scale);
        var style=barLook.Classic?FontStyle.Regular:FontStyle.Bold;
        if(fontSize!=wanted||scaledFont==null||scaledFont.Style!=style){
            fontSize=wanted;
            var old=scaledFont;
            scaledFont=new Font("Microsoft YaHei UI",wanted,style,GraphicsUnit.Pixel);
            Font=scaledFont;if(old!=null)old.Dispose();
        }
        SuspendLayout();strip.SuspendLayout();
        int inside=Math.Max(1,w-2*edge);
        if(open.Orb!=folded&&IsHandleCreated)Host.SetFrame(Handle,folded);
        open.Orb=folded;
        open.EdgeKey=folded&&EdgeVisible?prefs.EdgeKey:null;
        open.EdgeLeft=open.EdgeKey!=null&&prefs.edgeLeft;
        UpdateBallRegion();
        open.Visible=folded;open.Bounds=new Rectangle(edge,edge,inside,Math.Max(1,h-2*edge));
        strip.Bounds=new Rectangle(edge,edge,inside,bar);
        int margin=Px(4),gap=Px(2),f=Px(90),second=Px(76),last=Px(49),action=Px(61);
        if(inside<Px(320)){f=Px(86);second=Px(68);action=Px(53);last=Px(45);}
        if(!barLook.Classic){
            if(inside>=Px(370)){margin=Px(7);gap=Px(5);f=Px(106);second=Px(84);last=Px(58);action=Px(72);}
            else if(inside>=Px(344)){margin=Px(6);gap=Px(4);f=Px(106);second=Px(84);last=Px(47);action=Px(58);}
            else{margin=Px(5);gap=Px(4);f=Px(88);second=Px(74);last=Px(44);action=Px(56);}
        }
        int y=Px(3),line=bar-y*2,end=inside-margin;
        followButton.Bounds=new Rectangle(margin,y,f,line);
        floatButton.Bounds=new Rectangle(followButton.Right+gap,y,second,line);
        fold.Bounds=new Rectangle(end-last,y,last,line);
        resize.Bounds=pinButton.Bounds=new Rectangle(fold.Left-gap-action,y,action,line);
        grip.Bounds=new Rectangle(floatButton.Right+gap,y,Math.Max(1,pinButton.Left-floatButton.Right-gap*2),line);
        // Keep icons in pairs, never at the expense of the caption or drag handle.
        followButton.ShowGlyph=floatButton.ShowGlyph=!barLook.Classic&&inside>=Px(344)&&FitsGlyph(followButton)&&FitsGlyph(floatButton);
        fold.ShowGlyph=pinButton.ShowGlyph=resize.ShowGlyph=!barLook.Classic&&inside>=Px(370)&&FitsGlyph(fold)&&FitsGlyph(floating?pinButton:resize);
        hint.Bounds=new Rectangle(edge,bar+edge,inside,Math.Max(1,h-bar-2*edge));
        hint.Visible=strip.Visible=!folded;
        if(page!=null){page.Visible=!folded;page.Bounds=hint.Bounds;}
        if(folded)open.BringToFront();
        strip.ResumeLayout(false);ResumeLayout(false);Invalidate();
    }
    protected override void OnPaint(PaintEventArgs e){
        base.OnPaint(e);
        if(manualFold||ClientSize.Width<2||ClientSize.Height<2)return;
        int w=ClientSize.Width-1,h=ClientSize.Height-1;
        using(var edge=new Pen(barLook.Classic?Color.FromArgb(49,77,103):barLook.Colors.Rim))e.Graphics.DrawRectangle(edge,0,0,w,h);
        if(!floating)return;
        using(var corner=new Pen(barLook.Classic?Color.FromArgb(108,150,170):barLook.Colors.Sub,Math.Max(1,Px(1)))){
            for(int i=4;i<=10;i+=4)e.Graphics.DrawLine(corner,w-Px(i),h-Px(2),w-Px(2),h-Px(i));
        }
    }
}
}
