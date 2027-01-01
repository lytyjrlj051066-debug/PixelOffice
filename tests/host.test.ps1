# Optional integration test for Windows x64. Fixtures are created on a fresh
# desktop without DESKTOP_SWITCHDESKTOP. Only the test worker binds to it.
# Never show a test window if that isolated desktop cannot be verified.
$ErrorActionPreference='Stop'
$dll=Join-Path (Split-Path -Parent $PSScriptRoot) 'dock\OfficeDock.exe'
if(!(Test-Path -LiteralPath $dll -PathType Leaf)){throw 'Build the native dock before running the host test.'}
if(![Environment]::Is64BitProcess){throw 'Run these checks in 64-bit PowerShell.'}
if(-not ('WindowSurfaceTrial' -as [type])){
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Reflection;
using System.Threading;
public static class WindowSurfaceTrial {
 [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr CreateDesktop(string name,IntPtr device,IntPtr mode,uint flags,uint access,IntPtr sa);
 [DllImport("user32.dll", SetLastError=true)] static extern bool CloseDesktop(IntPtr d);
 [DllImport("user32.dll", SetLastError=true)] static extern bool SetThreadDesktop(IntPtr d);
 [DllImport("user32.dll")] static extern IntPtr GetThreadDesktop(uint tid);
 [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
 [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern IntPtr GetModuleHandle(string module);
 [DllImport("kernel32.dll", CharSet=CharSet.Ansi, ExactSpelling=true)] static extern IntPtr GetProcAddress(IntPtr module,string name);
 [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr CreateWindowEx(uint ex,string cls,string title,uint style,int x,int y,int w,int h,IntPtr owner,IntPtr menu,IntPtr module,IntPtr arg);
 [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr w);
 [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr w,int mode);
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
 [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern ushort RegisterClass(ref Wc c);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool UnregisterClass(string name,IntPtr instance);
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct Wc {public uint style;public IntPtr proc;public int a,b;public IntPtr instance,icon,cursor,brush,menu;public string name;}
 static List<string> notes=new List<string>();
 static Exception failure;
 static IntPtr d,instance;
 static MethodInfo test;
 static List<IntPtr> windows=new List<IntPtr>();
 static List<string> classes=new List<string>();
 static void Require(bool ok,string description){if(!ok)throw new Exception(description+" code="+Marshal.GetLastWin32Error());}
 static IntPtr Make(string cls,uint style,uint ex,IntPtr owner){
   Require(GetThreadDesktop(GetCurrentThreadId())==d,"not on isolated desktop");
   if(!classes.Contains(cls)){
     Wc c=new Wc{proc=GetProcAddress(GetModuleHandle("user32.dll"),"DefWindowProcW"),instance=instance,name=cls};
     Require(RegisterClass(ref c)!=0,"test class "+cls);
     classes.Add(cls);
   }
   var w=CreateWindowEx(ex,cls,"",style&~0x10000000U,650,180,570,978,owner,IntPtr.Zero,instance,IntPtr.Zero);
   Require(w!=IntPtr.Zero,"native fixture create");
   windows.Add(w);
   ShowWindow(w,4);
   Require(IsWindowVisible(w),"isolated window visibility");
   return w;
 }
 static void Check(IntPtr h,bool want,string what){
   object[] args={h,null,1.0};
   bool got=(bool)test.Invoke(null,args);
   if(got!=want)throw new Exception(what+" wanted="+want+" got="+got);
   notes.Add("PASS "+what+" eligible="+got);
 }
 static void Worker(){
   try {
     IntPtr init=GetThreadDesktop(GetCurrentThreadId());
     Require(init!=d&&SetThreadDesktop(d)&&GetThreadDesktop(GetCurrentThreadId())==d,"isolated test desktop");
     var main=Make("Chrome_WidgetWin_1",0x14070000,0x00240100,IntPtr.Zero);
     Check(main,true,"resizable main");
     var second=Make("Chrome_WidgetWin_1",0x14cf0000,0x100,IntPtr.Zero);
     Check(main,true,"second main does not block first");
     Check(second,true,"second main also eligible");
     foreach(string cls in new[]{"Chrome_WidgetWin_1","Chrome_WidgetWin_2","TopLevelWindowForOverflowXamlIsland","NotifyIconOverflowWindow","Chrome_WidgetWin_0"}){
       var popup=Make(cls,0x94000000,0x00200088,IntPtr.Zero);
       Check(popup,false,cls+" direct");
       Check(main,false,cls+" visible alongside main");
       ShowWindow(popup,0);
       Check(main,true,cls+" dismissed");
     }
     var owned=Make("Chrome_WidgetWin_1",0x14070000,0x00240100,main);
     Check(owned,false,"owned dialog");
     Check(main,false,"owner blocked");
     ShowWindow(owned,0);
     Check(main,true,"owner restored");
     var flyout=Make("Chrome_WidgetWin_1",0x14070000,0x00200108,IntPtr.Zero);
     Check(flyout,false,"topmost auxiliary with regular frame bits");
     Check(main,false,"non-activating auxiliary blocks main");
     ShowWindow(flyout,0);
     Check(main,true,"main after topmost auxiliary");
     ShowWindow(main,0);
     Check(main,false,"hidden main");
     ShowWindow(main,4);
     Check(main,true,"visible again");
     var t=System.Diagnostics.Stopwatch.StartNew();
     for(int k=0;k<200;k++)if(!(bool)test.Invoke(null,new object[]{main,null,1.0}))throw new Exception("unstable host");
     notes.Add("PASS 200 calls incl. interop and reflection in "+t.ElapsedMilliseconds+" ms");
   }catch(Exception ex){failure=ex;}
   finally{
     for(int i=windows.Count-1;i>=0;--i)DestroyWindow(windows[i]);
     foreach(var cls in classes)UnregisterClass(cls,instance);
   }
 }
 public static string Run(string path){
   notes.Clear(); windows.Clear(); classes.Clear(); failure=null;
   test=Assembly.Load(System.IO.File.ReadAllBytes(path)).GetType("PixelOffice.Host").GetMethod("Area",BindingFlags.Public|BindingFlags.Static);
   instance=GetModuleHandle(null);
   // Read and write desktop objects, create test windows and enumerate them.
   const uint permissions=0x01|0x02|0x40|0x80;
   d=CreateDesktop("PixelOfficeTest-"+Guid.NewGuid().ToString("N"),IntPtr.Zero,IntPtr.Zero,0,permissions,IntPtr.Zero);
   Require(d!=IntPtr.Zero,"create isolated desktop");
   try{
     var t=new Thread(Worker){IsBackground=true};
     t.Start();
     t.Join();
   }finally{Require(CloseDesktop(d),"close isolated desktop");}
   if(failure!=null)throw new Exception(string.Join("\n",notes)+"\n"+failure);
   return string.Join("\n",notes);
 }
}
'@
}
[WindowSurfaceTrial]::Run($dll)
