using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

namespace PixelOffice {
// Draw each silhouette on its own logical canvas. Mirroring is done before
// drawing the shell, and undone locally for symbols and the numerical plate.
internal static class EdgeArt {
    public static Size Logical(string key){
        switch(key){
            case "peek":return new Size(48,72);
            case "bay":return new Size(44,78);
            case "moon":return new Size(40,58);
            case "cat":return new Size(48,74);
            case "rail":return new Size(24,70);
            case "arcade":return new Size(42,76);
            case "shelf":return new Size(64,60);
            case "rocket":return new Size(62,56);
            default:return Size.Empty;
        }
    }
    public static void Paint(Graphics g,Size size,string key,bool left,string kind,int n,bool blink,bool focus){
        Size logical=Logical(key);
        if(logical.IsEmpty||size.Width<=0||size.Height<=0)return;
        var saved=g.Save();
        try{
            g.SmoothingMode=SmoothingMode.AntiAlias;
            g.PixelOffsetMode=PixelOffsetMode.Half;
            g.ScaleTransform((float)size.Width/logical.Width,(float)size.Height/logical.Height);
            new Painter(g,left,kind,n,blink,focus).Draw(key,logical.Width);
        }finally{g.Restore(saved);}
    }
    // The outside shape never changes with count, blinking or task status.
    // Build scanline spans only when the caller needs a new Win32 region.
    public static Region Outline(Size size,string key,bool left){
        using(var path=new GraphicsPath(FillMode.Winding)){
            if(size.Width<=0||size.Height<=0||Logical(key).IsEmpty)return new Region(path);
            using(var image=new Bitmap(size.Width,size.Height,PixelFormat.Format32bppPArgb)){
                using(var surface=Graphics.FromImage(image))Paint(surface,size,key,left,"work",3,false,false);
                var data=image.LockBits(new Rectangle(Point.Empty,size),ImageLockMode.ReadOnly,image.PixelFormat);
                try{
                    var row=new int[size.Width];
                    for(int y=0;y<size.Height;y++){
                        Marshal.Copy(IntPtr.Add(data.Scan0,y*data.Stride),row,0,row.Length);
                        int x=0;
                        while(x<row.Length){
                            // Sign bit of ARGB is set when alpha is at least 128.
                            while(x<row.Length&&row[x]>=0)x++;
                            int start=x;
                            while(x<row.Length&&row[x]<0)x++;
                            if(x>start)path.AddRectangle(new Rectangle(start,y,x-start,1));
                        }
                    }
                }finally{image.UnlockBits(data);}
            }
            return new Region(path);
        }
    }

    sealed class Painter {
        const int Ink=0x08152c,Light=0xeefffc,Mint=0xa6fff0,Yellow=0xffbf43,Blush=0xff8a91;
        const int Gold=-1,Glass=-2,Slate=-3,Steel=-4,Hazard=-5,Peach=-6,Rail=-7,Violet=-8,Wood=-9,Enamel=-10;
        readonly Graphics g;
        readonly bool left,blink,focus;
        readonly string kind;
        readonly int n,hue,dark;

        public Painter(Graphics graphics,bool onLeft,string status,int count,bool blinking,bool focused){
            g=graphics;left=onLeft;kind=status;n=count;blink=blinking;focus=focused;
            switch(kind){
                case "work":hue=0x5bf3d5;dark=0x0a4144;break;
                case "wait":hue=0xffcf62;dark=0x5b3204;break;
                case "done":hue=0x94c6ff;dark=0x122b61;break;
                case "stop":hue=0xff858c;dark=0x591734;break;
                default:hue=0xc9d8e7;dark=0x273b50;break;
            }
        }
        public void Draw(string key,int width){
            Unmirror(width);
            switch(key){
                case "peek":Peek();break;
                case "bay":Bay();break;
                case "moon":Moon();break;
                case "cat":Cat();break;
                case "rail":Handle();break;
                case "arcade":Arcade();break;
                case "shelf":Shelf();break;
                case "rocket":Rocket();break;
            }
        }
        static Color Rgb(int value){return Color.FromArgb(value|unchecked((int)0xff000000));}
        static Brush Fill(int color,RectangleF bounds){
            if(color>=0)return new SolidBrush(Rgb(color));
            int top,mid,bottom;
            switch(color){
                case Gold:top=0xfff6b5;mid=0xffd260;bottom=0xffac29;break;
                case Glass:top=0xa0fff5;mid=0x54d8d1;bottom=0x27719b;break;
                case Slate:top=0x355273;mid=0x1b304d;bottom=0x101f36;break;
                case Steel:top=0xb8d4e1;mid=0x587594;bottom=0x2b4665;break;
                case Hazard:top=0xfff7b1;mid=0xffb53a;bottom=0xd46b26;break;
                case Peach:top=0xfff1df;mid=0xffc5bc;bottom=0xeb8495;break;
                case Rail:top=0x3e5874;mid=0x102039;bottom=0x244767;break;
                case Violet:top=0xebe1ff;mid=0xad97f3;bottom=0x7668bc;break;
                case Wood:top=0xffd795;mid=0xc76533;bottom=0x763a29;break;
                case Enamel:top=0xfffedc;mid=0xb4d7eb;bottom=0x5d92ae;break;
                default:throw new ArgumentException("Unknown finish");
            }
            var brush=new LinearGradientBrush(bounds,Rgb(top),Rgb(bottom),color==Glass?72f:90f);
            brush.InterpolationColors=new ColorBlend(3){
                Positions=new[]{0f,.5f,1f},Colors=new[]{Rgb(top),Rgb(mid),Rgb(bottom)}
            };
            return brush;
        }
        void Unmirror(float width){
            if(!left)return;
            g.TranslateTransform(width,0);g.ScaleTransform(-1,1);
        }
        GraphicsState At(float x,float y,float scale=1){
            var original=g.Save();
            g.TranslateTransform(x,y);
            if(scale!=1)g.ScaleTransform(scale,scale);
            return original;
        }
        static PointF[] Points(float[] xy){
            var vertices=new PointF[xy.Length/2];
            for(int i=0;i<vertices.Length;i++)vertices[i]=new PointF(xy[i*2],xy[i*2+1]);
            return vertices;
        }
        void Poly(int color,params float[] xy){
            var vertices=Points(xy);
            if(color>=0){
                using(var b=new SolidBrush(Rgb(color)))g.FillPolygon(b,vertices);
            }else{
                using(var shape=new GraphicsPath()){
                    shape.AddPolygon(vertices);
                    using(var b=Fill(color,shape.GetBounds()))g.FillPath(b,shape);
                }
            }
        }
        void Box(float x,float y,float w,float h,int color,float radius=0){
            var bounds=new RectangleF(x,y,w,h);
            using(var b=Fill(color,bounds)){
                if(radius<=0){g.FillRectangle(b,bounds);return;}
                float d=Math.Min(radius*2,Math.Min(w,h));
                using(var path=new GraphicsPath()){
                    path.AddArc(x,y,d,d,180,90);path.AddArc(x+w-d,y,d,d,270,90);
                    path.AddArc(x+w-d,y+h-d,d,d,0,90);path.AddArc(x,y+h-d,d,d,90,90);
                    path.CloseFigure();g.FillPath(b,path);
                }
            }
        }
        void Disc(float x,float y,float r,int color,int edge=Ink,float border=0){
            var bounds=new RectangleF(x-r,y-r,2*r,2*r);
            using(var b=Fill(color,bounds))g.FillEllipse(b,bounds);
            if(border>0)using(var p=new Pen(Rgb(edge),border))g.DrawEllipse(p,bounds);
        }
        static Pen Stroke(int color,float width){
            return new Pen(Rgb(color),width){LineJoin=LineJoin.Round,StartCap=LineCap.Round,EndCap=LineCap.Round};
        }
        void Line(int color,float width,params float[] xy){
            using(var p=Stroke(color,width))g.DrawLines(p,Points(xy));
        }
        void Crew(float x,float y,float scale){
            var original=At(x,y,scale);
            const int c=0x512e0c;
            Poly(c,2,1,7,1,7,2,8,2,8,6,7,6,7,7,2,7,2,6,1,6,1,2,2,2);
            Poly(c,2,8,7,8,7,9,9,9,9,13,0,13,0,9,2,9);
            Poly(c,10,2,14,2,14,3,15,3,15,6,14,6,14,7,10,7,10,6,9,6,9,3,10,3);
            Poly(c,10,8,14,8,14,9,16,9,16,13,11,13,11,10,10,10);
            g.Restore(original);
        }
        void Count(float x,float y,float w,float h){
            AgentOrb.Letter(g,AgentOrb.Label(n),new RectangleF(x,y,w,h),Rgb(0x452400));
        }
        void Badge(float x,float y,float w,float h,bool metal=false){
            var original=At(x,y);Unmirror(w);
            if(metal){
                Poly(Ink,3,0,w,0,w,h-3,w-3,h,0,h,0,3);
                Poly(Gold,4,2,w-2,2,w-2,h-4,w-4,h-2,2,h-2,2,4);
                Box(5,2,w-8,1.5f,0xfff5ba);
            }else{
                Box(0,0,w,h,Ink,h/2);Box(1.8f,1.8f,w-3.6f,h-3.6f,Gold,h/2);
                Box(6,2.5f,w-12,1,0xfff8cf,.5f);
            }
            float scale=n>99?.58f:n>=10?.69f:.8f;
            Crew(4,(h-13*scale)*.5f-.3f,scale);
            float start=5+16*scale;
            Count(start,h*.5f-5.2f,w-4-start,10.4f);
            g.Restore(original);
        }
        void Glyph(float x,float y,float r){
            var original=At(x,y);Unmirror(0);
            Disc(0,0,r,hue,Ink,1.8f);
            if(focus)using(var p=new Pen(Color.White,1.25f))g.DrawEllipse(p,-r+1,-r+1,2*r-2,2*r-2);
            float s=(r-1)/8;g.ScaleTransform(s,s);
            switch(kind){
                case "work":
                    Box(-5.9f,-2.5f,2.2f,5,dark,1);Box(-2.6f,-5,2.2f,10,dark,1);
                    Box(.7f,-6.5f,2.2f,13,dark,1);Box(4,-3,2.2f,6,dark,1);break;
                case "wait":
                    Line(dark,3,0,-5,0,1);Disc(0,4.8f,1.6f,dark);break;
                case "done":
                    Line(dark,2.5f,-5,0,-1.6f,3.4f,5,-4);break;
                case "stop":
                    Line(dark,2.6f,-4,-4,4,4);Line(dark,2.6f,-4,4,4,-4);break;
                case "idle":
                    Disc(-4,0,1.4f,dark);Disc(0,0,1.4f,dark);Disc(4,0,1.4f,dark);break;
                default:
                    AgentOrb.Letter(g,"?",new RectangleF(-4,-5.5f,8,11),Rgb(dark));break;
            }
            g.Restore(original);
        }
        void Face(float x,float y,float scale=1){
            var original=At(x,y,scale);
            Box(0,0,27,21,Ink);Box(1,1,25,18,0x072639);Box(1,1,25,3,0x114256);
            Box(2,2,14,1,0x25596b);Box(18,2,4,1,0x25596b);
            foreach(int a in new[]{5,18}){
                if(blink||kind=="idle")Box(a-1,11,6,2,hue);
                else if(kind=="done")Poly(hue,a-1,13,a-1,9,a+1,9,a+1,7,a+4,7,a+4,9,a+6,9,a+6,13,a+4,13,a+4,11,a+1,11,a+1,13);
                else if(kind=="stop"){Line(hue,2,a,8,a+4,13);Line(hue,2,a,13,a+4,8);}
                else{Box(a,7,4,6,hue);Box(a,7,2,2,Light);}
            }
            Box(3,14,5,2,Blush);Box(19,14,5,2,Blush);
            if(kind=="wait")Box(12,14,3,4,hue);
            else if(kind=="stop"){Box(10,16,7,2,hue);Box(12,14,3,2,hue);}
            else if(kind=="idle"||kind=="unknown")Box(12,16,4,1,hue);
            else Poly(hue,10,14,12,14,12,16,15,16,15,14,17,14,17,17,15,17,15,18,12,18,12,17,10,17);
            g.Restore(original);
        }
        void Terminal(float x,float y,float scale=1){
            var original=At(x,y,scale);
            Poly(Ink,5,0,34,0,34,2,37,2,37,5,39,5,39,27,37,27,37,30,34,30,34,32,5,32,5,30,2,30,2,28,0,28,0,4,2,4,2,2,5,2);
            Poly(Glass,5,2,33,2,33,4,36,4,36,6,37,6,37,26,35,26,35,29,4,29,4,27,2,27,2,5,5,5);
            Box(5,2,25,2,0xeefff5);Box(2,6,2,16,Mint);Box(34,6,2,20,0x248b9d);
            Box(4,27,30,2,0x2facc0);Box(7,27,14,1,Mint);
            Face(6,5);g.Restore(original);
        }
        void Glove(int x,int y,bool paw=false){
            var original=At(x,y);
            Poly(Ink,4,0,12,0,12,2,15,2,15,4,16,4,16,13,14,13,14,16,3,16,3,14,1,14,1,12,0,12,0,5,2,5,2,2,4,2);
            Poly(paw?0xffc6b5:0x89b7cc,4,2,12,2,12,4,14,4,14,12,12,12,12,14,4,14,4,12,2,12,2,5,4,5);
            Poly(paw?0xfff0d9:Light,4,2,11,2,11,4,13,4,13,10,4,10,4,9,2,9,2,5,4,5);
            if(paw){
                Box(4,5,2,2,Blush);Box(7,4,2,3,Blush);Box(10,5,2,2,Blush);Box(6,8,5,4,Blush,1);
            }else{
                Box(6,3,2,4,0x7dbdcd);Box(10,3,1.5f,4,0x7dbdcd);Box(4,11,7,1,Mint);
            }
            g.Restore(original);
        }
        void Screw(int x,int y){
            Disc(x,y,2.2f,Ink);Disc(x,y,1.3f,0xacbecd);
            Line(0x475b7a,.8f,x-.7f,y+.7f,x+.7f,y-.7f);
        }
        void Peek(){
            Poly(Ink,47,13,33,13,33,17,29,17,29,50,25,50,25,57,31,57,31,62,48,62,48,13);
            Box(34,17,14,37,0x3598ac);Box(40,17,8,35,0x295273);
            Box(36,28,8,20,0x8bf6d9);Box(34,25,5,24,Ink);
            Poly(Ink,11,42,38,42,38,57,10,57,10,47,8,47,8,44);
            Box(14,45,20,10,0x226083);Box(15,48,8,5,0x4fa6b9);
            Box(30,7,18,10,Ink);Box(34,10,14,5,0x39839b);Box(32,49,16,11,Ink);
            Line(Ink,4,14,21,11,11);Line(0x9fdada,1.6f,14,20,11,11);
            Disc(10.5f,9,4.5f,Yellow,Ink,1.9f);Box(8,7,3,2,0xfff8be);
            var original=At(23,34);g.RotateTransform(-9);g.TranslateTransform(-23,-34);
            Terminal(3,17);Box(1,28,5,11,Ink,1);Box(2.5f,29,3,7,0x4cc3bb);
            g.Restore(original);
            Glove(31,3);Glove(32,47);
            Badge(0,51,35,20);Glyph(38.7f,42,8.3f);
            Box(1,15,2,6,Light);Box(0,17,5,2,Light);
        }
        void Bay(){
            Poly(Ink,44,0,19,0,10,9,10,15,4,15,0,20,0,56,6,62,10,62,10,69,19,78,44,78);
            Poly(Steel,44,2,20,2,12,10,12,18,6,18,2,22,2,54,7,59,12,59,12,68,20,76,44,76);
            Poly(Ink,44,10,19,10,16,13,16,21,6,21,6,55,16,55,16,66,20,69,44,69);
            Poly(Hazard,43,4,21,4,16,9,16,14,20,14,25,9,43,9);
            Poly(Hazard,43,74,21,74,16,69,16,65,21,65,25,69,43,69);
            for(int x=27;x<=37;x+=5){
                Poly(Ink,x,5,x+2.7f,5,x-.3f,9,x-3,9);
                Poly(Ink,x,73,x+2.7f,73,x-.3f,69,x-3,69);
            }
            Poly(0x121f34,43,12,30,12,26,16,19,16,13,22,9,22,9,46,43,46);
            Box(3,25,4,24,Ink);Box(3,26,2,18,hue);Box(3,28,1,9,Light);
            Face(10,21,1.06f);Box(12,18,12,1.6f,0x8daab9);
            Box(40,17,4,38,0x66849a);Box(42,18,2,37,0x384e6a);
            Screw(9,19);Screw(9,57);Screw(16,11);Screw(16,66);
            Badge(5,45,36,19,true);Glyph(34,14,7.8f);
        }
        void Moon(){
            Disc(31,29,29,Glass,Ink,2.2f);Disc(31,29,25.8f,Slate,0x205675,1.1f);
            Disc(31,29,21.8f,0x0b263e,0x4e8096,1.3f);
            using(var pen=Stroke(0xd2fffe,1.5f))g.DrawArc(pen,4,2,54,54,206,62);
            using(var pen=Stroke(hue,2))g.DrawArc(pen,5,3,52,52,162,31);
            Face(11,15,.98f);Box(13,36,22,1.5f,0x5e96ac);
            Box(11,10,1.8f,6,Light);Box(9,12,5.8f,2,Light);
            Badge(0,38,35,20);Glyph(32,9,7.8f);
        }
        void Cat(){
            Poly(Ink,4,24,4,7,6,7,6,3,10,3,10,5,13,5,13,8,16,8,16,10,26,10,26,8,29,8,29,5,32,5,32,3,37,3,37,7,39,7,39,23,44,23,44,42,40,42,40,53,48,53,48,65,34,65,34,59,13,59,13,54,6,54,6,48,2,48,2,43,0,43,0,26,2,26,2,24);
            Poly(Peach,6,27,6,7,9,7,9,9,12,9,12,12,16,12,16,13,27,13,27,11,30,11,30,8,33,8,33,6,35,6,35,9,37,9,37,25,40,25,40,40,38,40,38,48,33,48,33,52,12,52,12,48,7,48,7,44,4,44,4,27);
            Poly(0xe87796,8,11,10,11,10,14,13,14,13,17,8,17);
            Poly(0xe87796,34,10,34,17,29,17,29,14,32,14,32,10);
            Box(15,14,12,2,0xfff3df);Box(16,17,2,3,0xf28c83);
            Box(20,16,2,4,0xf28c83);Box(24,17,2,3,0xf28c83);
            Box(5,21,33,25,Ink,5);Face(8,23);
            Box(5,35,4,1,Light);Box(3,39,6,1,Light);Box(34,35,7,1,Light);Box(34,39,7,1,Light);
            Glove(32,12,true);Glove(32,47,true);Glyph(11,48,8);
            Badge(11,55,35,19);
        }
        void Handle(){
            Poly(Ink,24,0,16,0,16,2,10,2,10,4,6,4,6,7,4,7,4,12,2,12,2,20,0,20,0,51,2,51,2,58,4,58,4,63,6,63,6,66,10,66,10,68,16,68,16,70,24,70);
            Poly(Rail,24,2,16,2,16,4,10,4,10,6,8,6,8,9,6,9,6,18,4,18,4,53,6,53,6,61,9,61,9,64,12,64,12,66,16,66,16,68,24,68);
            Box(17,3,5,64,0x111e33);Box(20,5,2,60,0x52728e);
            Box(0,14,23,39,Ink,10);Box(2,16,19,35,Gold,8);
            Box(4,24,1.2f,17,0xfff6b1,1);
            var original=g.Save();Unmirror(23);
            Crew(5.3f,19.5f,.78f);Count(3.25f,33,16.5f,12);
            g.Restore(original);
            Box(9,9,9,1.6f,0x83a5b9);Box(11,6,7,1.6f,0x83a5b9);
            Glyph(13,59,8.4f);
        }
        void Arcade(){
            Poly(Ink,42,1,10,1,10,3,5,3,5,5,2,5,2,9,0,9,0,65,2,65,2,69,6,69,6,72,13,72,13,75,42,75);
            Poly(Violet,42,3,10,3,10,5,6,5,6,7,4,7,4,11,2,11,2,62,4,62,4,67,7,67,7,70,15,70,15,73,42,73);
            Box(4,8,2,52,0xeadfff);Box(39,4,3,68,0x6854a5);
            Box(7,7,33,28,0x39285f,3);Face(10,10);
            Box(11,32,13,1,0xa496cf);Box(31,32,5,1.4f,hue);
            Poly(Ink,10,37,15,37,15,42,20,42,20,47,15,47,15,52,10,52,10,47,5,47,5,42,10,42);
            Box(11,38,3,5,0x6475a9);Box(6,43,12,1.5f,0x7a88bf);
            Disc(24,49,3.5f,0xff6d9c,Ink,1.6f);Box(22,47,3,1,0xffd5e5);
            Glyph(32,42,8.4f);Badge(4,53,35,19);
        }
        void Shelf(){
            Box(48,0,16,60,Ink);Box(51,0,13,60,0x824c36);Box(51,0,3,60,0xf6b367);
            Box(57,2,2,29,0x572e28);Box(60,8,2,16,0xa66136);
            Box(21,27,16,7,Ink);Box(25,28,9,5,0x86d1dd);
            Terminal(12,3,.84f);
            Poly(Ink,4,32,4,25,1,25,1,22,0,22,0,14,6,14,6,10,12,10,12,16,17,16,17,23,15,23,15,34);
            Poly(0x45b87e,7,24,4,24,4,20,2,20,2,16,7,16,7,21,9,21,9,13,11,13,11,20,13,20,13,18,16,18,16,22,12,22,12,25,7,25);
            Box(2,16,4,2,0xaff76f);Box(9,12,2,4,0xc9fa72);Box(4,25,11,2,0xffe4b9);Box(5,27,9,6,0xde715b);
            Box(45,25,13,9,Ink);Box(47,25,8,7,Light);Box(47,26,8,2,0xa4603b);Box(55,27,2,3,Yellow);
            Box(0,32,64,11,Ink);Box(2,34,62,7,Wood);Box(4,34,60,2,0xffdb90);Box(12,38,18,1,0x975033);
            Box(14,42,47,14,Ink);Box(17,42,41,11,0xa75a39);Box(19,43,37,3,0xdd8d4d);
            Box(6,42,6,10,Ink);Box(7,42,3,7,0xd18d57);
            Glyph(51,15,9);Badge(16,40,36,20,true);
        }
        void Rocket(){
            Poly(Ink,62,19,48,19,43,10,36,5,24,5,26,14,13,17,8,21,2,25,0,30,4,35,12,40,23,42,16,51,25,54,38,50,45,44,51,39,62,39);
            Poly(0xec5f50,60,21,45,22,40,12,34,8,27,8,30,18,24,39,20,49,26,51,37,46,46,37,61,37);
            Poly(0xffb470,28,8,34,8,40,12,42,19,37,17,33,11,29,11);
            Poly(Enamel,3,30,10,23,20,18,35,16,49,22,50,34,38,40,24,41,12,38);
            Poly(0xfb7a68,3,30,11,22,16,21,13,29,16,37,10,36);
            Box(7,28,5,2,0xfff0c7);Box(48,17,8,22,Ink,2);Box(50,19,4,17,0x668da5);Box(51,20,3,6,Light);
            Disc(29,26,14.7f,Glass,Ink,2);Disc(29,26,11.7f,0x0b2238,0x24618a,1);
            Face(20,18.5f,.685f);
            Poly(hue,56,22,62,22,62,25,59,25,59,28,62,28,62,34,56,34);
            Glyph(49,11,8);Badge(21,36,36,20);
        }
    }
}
}
