using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace PixelOffice {
internal sealed class BarButton:Button {
    bool hot,down,selected;
    public bool Orb, Blink;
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
    protected override void OnPaint(PaintEventArgs e){
        int w=Width,h=Height;
        if(w<3||h<3)return;
        Graphics g=e.Graphics;
        bool focus=Focused&&ShowFocusCues;
        if(Orb){
            g.Clear(Color.FromArgb(8,21,42));
            AgentOrb.Paint(g,ClientSize,TaskKind,Agents,Blink,focus||down);
            return;
        }
        g.Clear(BackColor);
        Color accent=Color.FromArgb(125,241,211);
        Color ink=selected?accent:(hot?Color.White:ForeColor);
        float unit=Font.Unit==GraphicsUnit.Pixel?Math.Max(1F,Font.Size/12.5F):1F;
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
        bool vertical=Text.Contains("\n");
        var flags=TextFormatFlags.NoPrefix|TextFormatFlags.NoPadding|TextFormatFlags.VerticalCenter|
                  TextFormatFlags.HorizontalCenter|TextFormatFlags.PreserveGraphicsClipping;
        if(!vertical)flags|=TextFormatFlags.SingleLine;
        Rectangle place=ClientRectangle;
        if(vertical){
            var parts=Text.Split('\n');
            int step=Math.Min(h/parts.Length,(int)Math.Round(20*unit));
            for(int i=0;i<parts.Length;i++)
                TextRenderer.DrawText(g,parts[i],Font,new Rectangle(0,(h-parts.Length*step)/2+i*step,w,step),ink,flags|TextFormatFlags.SingleLine);
        }else TextRenderer.DrawText(g,Text,Font,place,ink,flags);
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
    int Edge {get{return floating&&manualFold?0:Math.Max(1,(int)Math.Round((floating?6:1)*scale));}}
    int Px(int value){return (int)Math.Round(value*scale);}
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
        AddAction(fold,"收起","收起办公室，点小按钮展开",3);
        AddAction(open,"办\n公\n室","展开像素办公室",0);open.ForeColor=mint;
        grip.BackColor=panel;grip.TabStop=false;
        grip.Paint+=(s,e)=>{
            if(!floating||grip.Width<Px(14))return;
            int mid=grip.Width/2,cy=grip.Height/2;
            var ink=Color.FromArgb(143,168,193);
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
        BackColor=panel;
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
        open.Text=floating?"":"办\n公\n室";
        if(!floating)ResetBall();
        SetBallHint();
        open.Invalidate();grip.Invalidate();
    }
    void LayoutChildren(bool folded){
        int w=ClientSize.Width,h=ClientSize.Height,edge=Edge;
        int bar=Px(36);
        float wanted=(float)(12.5*scale);
        if(fontSize!=wanted){
            fontSize=wanted;
            var old=scaledFont;
            scaledFont=new Font("Microsoft YaHei UI",wanted,FontStyle.Regular,GraphicsUnit.Pixel);
            Font=scaledFont;if(old!=null)old.Dispose();
        }
        SuspendLayout();strip.SuspendLayout();
        int inside=Math.Max(1,w-2*edge);
        open.Orb=floating&&folded;
        UpdateBallRegion();
        open.Visible=folded;open.Bounds=new Rectangle(edge,edge,inside,Math.Max(1,h-2*edge));
        strip.Bounds=new Rectangle(edge,edge,inside,bar);
        int margin=Px(4),gap=Px(2),f=Px(90),second=Px(76),last=Px(49),action=Px(61);
        if(inside<Px(320)){f=Px(86);second=Px(68);action=Px(53);last=Px(45);}
        int y=Px(3),line=bar-y*2,end=inside-margin;
        followButton.Bounds=new Rectangle(margin,y,f,line);
        floatButton.Bounds=new Rectangle(followButton.Right+gap,y,second,line);
        fold.Bounds=new Rectangle(end-last,y,last,line);
        resize.Bounds=pinButton.Bounds=new Rectangle(fold.Left-gap-action,y,action,line);
        grip.Bounds=new Rectangle(floatButton.Right+gap,y,Math.Max(1,pinButton.Left-floatButton.Right-gap*2),line);
        hint.Bounds=new Rectangle(edge,bar+edge,inside,Math.Max(1,h-bar-2*edge));
        hint.Visible=strip.Visible=!folded;
        if(page!=null){page.Visible=!folded;page.Bounds=hint.Bounds;}
        if(folded)open.BringToFront();
        strip.ResumeLayout(false);ResumeLayout(false);Invalidate();
    }
    protected override void OnPaint(PaintEventArgs e){
        base.OnPaint(e);
        if((floating&&manualFold)||ClientSize.Width<2||ClientSize.Height<2)return;
        int w=ClientSize.Width-1,h=ClientSize.Height-1;
        using(var edge=new Pen(Color.FromArgb(49,77,103)))e.Graphics.DrawRectangle(edge,0,0,w,h);
        if(!floating||manualFold)return;
        using(var corner=new Pen(Color.FromArgb(108,150,170),Math.Max(1,Px(1)))){
            for(int i=4;i<=10;i+=4)e.Graphics.DrawLine(corner,w-Px(i),h-Px(2),w-Px(2),h-Px(i));
        }
    }
}
}
