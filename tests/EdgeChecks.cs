using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

namespace PixelOffice {
internal static partial class WindowChecks {
    internal static readonly string[] EdgeKeys={"bay","peek","moon","cat","rail","arcade","shelf","rocket"};
    static void CheckEdgePreferences(string file,string folder,string preview){
        bool ok;
        string old=File.ReadAllText(file);
        Assert(!old.Contains("edge"),"optional defaults omitted");
        var pref=WindowSettings.Read(file,out ok);
        Assert(ok&&!pref.edgeOff&&!pref.edgeLeft&&pref.EdgeKey=="bay"&&pref.edgeOffset==0,"upgrade old settings");
        File.WriteAllText(file,old.Replace("{","{\"edgeOffset\":5001,\"edgeStyle\":-1,"));
        pref=WindowSettings.Read(file,out ok);
        Assert(ok&&pref.floating&&!pref.pinned&&pref.EdgeKey=="bay"&&pref.edgeOffset==0,"invalid extras must not erase old choices");
        var widths=new[]{44,48,40,48,24,42,64,62};
        var heights=new[]{78,72,58,74,70,76,60,56};
        int count=0;
        for(int i=0;i<EdgeKeys.Length;i++){
            pref.edgeStyle=i;
            Assert(pref.EdgeKey==EdgeKeys[i]&&EdgeArt.Logical(pref.EdgeKey)==new Size(widths[i],heights[i]),"stable style id "+i);
            foreach(int dpi in new[]{96,120,144,168,192,240,288})
            foreach(var work in new[]{new Rectangle(-1920,-150,1920,1040),new Rectangle(25,31,1270,689),new Rectangle(1,2,40,51)})
            foreach(bool left in new[]{false,true})
            foreach(int offset in new[]{-5000,0,5000}){
                pref.edgeLeft=left;pref.edgeOffset=offset;
                Rectangle b=FloatingGeometry.Docked(work,dpi,pref);
                Assert(work.Contains(b)&&(left?b.Left==work.Left:b.Right==work.Right),"outside work area");
                if(offset==0)Assert(Math.Abs(b.Top-work.Top-work.Bottom+b.Bottom)<=1,"vertical center");
                else Assert(offset<0?b.Top==work.Top:b.Bottom==work.Bottom,"vertical bound");
                var target=FloatingGeometry.OpenInward(new Rectangle(0,0,500,690),work,dpi,pref);
                Assert(work.Contains(target),"expand into work area");
                var grab=new Point(b.Left+b.Width/2,b.Top+b.Height/2);
                var drop=new Point(left?work.Right-1:work.Left,offset<0?work.Top:offset>0?work.Bottom:grab.Y);
                FloatingGeometry.RememberEdge(pref,drop,b,grab,work,dpi);
                Assert(left!=pref.edgeLeft&&FloatingGeometry.Docked(work,dpi,pref).Y==b.Y,"drag to other side");
                count++;
            }
        }
        Console.WriteLine("PASS edge geometry: "+count+" cases, 7 DPIs, tiny and negative screens, old and invalid preferences");
        var path=Path.Combine(folder,"probe-24686.local.json");
        // A v0.9.1 folded window should first appear as a bay, without rewriting the old file.
        var legacy=new WindowSettings{floating=true,folded=true,pinned=false,wide=true};
        legacy.Remember(new Rectangle(1375,860,500,690),new Rectangle(0,0,1440,920),96);
        Assert(legacy.Save(path),"prepare folded state");
        old=File.ReadAllText(path);
        using(var form=new DockForm(true,24686,folder))form.CheckEdgeChoices(preview,old);
        using(var form=new DockForm(true,24686,folder))form.CheckEdgeRestart();
    }
}

internal sealed partial class DockForm {
    internal void CheckEdgeChoices(string preview,string legacy){
        CheckStart();
        Expect(Bounds==new Rectangle(1396,421,44,78)&&state=="collapsed"&&open.EdgeKey=="bay","default right bay");
        Expect(File.ReadAllText(settingsFile)==legacy,"no migration writes at launch");
        CheckFrame(true);
        foreach(var bad in new[]{null,"edge","edge set 0","edge set 1 left fox","edge set 2 right bay",
             "edge set 1 east bay","edge set 1 right bay ","edge set 1 right bay\n","edge set  1 right bay",
             "edge set 0 LEFT peek","edge set 1 left "+new string('a',40)})
            Expect(!EdgeMessage(bad)&&File.ReadAllText(settingsFile)==legacy,"reject malformed choices");
        Receive("layout full 21");
        foreach(var key in WindowChecks.EdgeKeys)
        foreach(bool left in new[]{false,true}){
            string side=left?"left":"right";
            Expect(EdgeMessage("edge set 1 "+side+" "+key),"select "+key);
            Expect(open.EdgeKey==key&&open.EdgeLeft==left&&ClientSize==EdgeArt.Logical(key),"native choice");
            Expect(Region.IsVisible(Width/2,Height/2)&&open.Bounds==ClientRectangle,"native hit area");
            Expect(!Region.IsVisible(left?Width-1:0,0),"transparent corner");
            CheckFrame(true);
            var outline=Region;
            var frames=new System.Collections.Generic.HashSet<string>();
            foreach(string status in new[]{"work","wait","done","stop","idle","unknown"}){
                foreach(int n in new[]{-1,0,3,12,99,125}){
                    UpdateBall(status,n);
                    Expect(Region==outline&&open.TaskKind==status&&open.Agents==n,"keep silhouette across live updates");
                    string file=preview!=null&&status=="work"&&n==3?Path.Combine(preview,"edge-"+key+"-"+side+".png"):null;
                    Expect(frames.Add(Convert.ToBase64String(PaintBar(file,true))),"distinct badge and state "+key+" "+status+" "+n);
                }
            }
        }
        EdgeMessage("edge set 1 right bay");
        Receive("orb 21 wait 125");
        Expect(open.AccessibleName.Contains("125 个")&&tips.GetToolTip(open).Contains("待确认"),"actual total in hint");
        TickBall(lastBall.AddSeconds(9));
        Expect(open.TaskKind=="unknown"&&open.Agents<0,"stale edge state cleared");
        var start=new Point(Bounds.Left+20,Bounds.Top+30);
        BeginDrag(start,DragEdge.Move,open);
        MoveDrag(new Point(start.X-1,start.Y+2));
        Expect(!dragged&&open.EdgeKey=="bay","click tolerance");
        MoveDrag(new Point(140,170));
        Expect(Width==60&&Height==60&&open.EdgeKey==null&&Region!=null,"round orb in transit");
        Expect(!EdgeMessage("edge set 1 left moon"),"no settings race while dragging");
        ClickButton(open);
        EndDrag();Application.DoEvents();
        Expect(manualFold&&Bounds==new Rectangle(0,140,44,78)&&open.EdgeLeft,"drop must snap without opening");
        ClickButton(open);
        Expect(Bounds==new Rectangle(8,0,500,690)&&!manualFold&&Region==null,"open inward and fit");
        CheckFrame(false);
        Expect(EdgeMessage("edge set 1 left cat")&&Width==500&&Height==690&&!prefs.pinned,"change style while open");
        ClickButton(fold);var prev=Bounds;RecreateHandle();CheckFrame(true);
        Expect(open.EdgeKey=="cat"&&Bounds==new Rectangle(0,141,48,74),"keep relative position and restore frame: "+prev+" then "+Bounds+" key "+open.EdgeKey+" offset "+prefs.edgeOffset);
        Expect(!Visible,"no foreground window");
        Console.WriteLine("PASS eight native edge styles, both sides, 576 distinct state/count renderings, expiry, drag, click, DWM, strict messages");
    }
    internal void CheckEdgeRestart(){
        CheckStart();CheckFrame(true);
        Expect(prefs.wide&&!prefs.pinned&&manualFold&&open.EdgeKey=="cat"&&open.EdgeLeft&&Bounds==new Rectangle(0,141,48,74),"restore custom edge");
        ClickButton(open);ClickButton(followButton);ClickButton(fold);
        Expect(open.EdgeKey==null&&Width==60&&Height==60,"edge preferences do not affect follow");
        var before=Bounds;
        Expect(EdgeMessage("edge set 1 right bay")&&Bounds==before&&open.EdgeKey==null,"keep follow anchor");
        Console.WriteLine("PASS custom edge restart and unchanged follow orb");
    }
}
}
