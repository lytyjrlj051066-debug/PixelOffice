'use strict';
// Read the user's last local route, never edit the app's saved layout. The keys
// are optional desktop implementation details. Fail closed when they change.
const fs=require('node:fs');
const path=require('node:path');
const routeKey='desktop-last-route-v1';
const local=/^\/local\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})(?:[?#].*)?$/i;
const empty=()=>({status:'unavailable',id:'',native:false,occupied:false});
function parseRoute(json){
 let data;
 try{data=JSON.parse(json)}catch{return empty()}
 const value=typeof data==='string'?data:data?.route;
 if(typeof value!=='string'||!value.startsWith('/')||value.length>4096)return empty();
 const id=local.exec(value)?.[1]?.toLowerCase()||'';
 return {...empty(),status:id?'local':'other',id};
}
function parseTabs(json,origin){
 try{
  const data=JSON.parse(json);
  const topo=data?.topology,right=topo?.right;
  if(!right?.open||topo.tabsHidden||!right.activeTabId||!Array.isArray(data.routes))return {};
  if(Array.isArray(right.tabIds)&&!right.tabIds.includes(right.activeTabId))return {};
  const match=data.routes.find(t=>t.tabId===right.activeTabId);
  if(!match)return {};
  const url=match.kind==='browser'?match.params?.restoreUrl:'';
  return {native:url===origin+'/'||url===origin,occupied:true};
 }catch{return {}}
}
class Desktop {
 constructor(root,origin='http://127.0.0.1:17641'){
  this.file=path.resolve(root,'..','.codex-global-state.sqlite');
  this.origin=origin;
 }
 close(){
  try{this.db?.close()}catch{}
  this.db=null;this.readAt=0;this.cached=null;this.version=null;this.identity=null;
 }
 open(st){
  const {DatabaseSync}=require('node:sqlite');
  this.db=new DatabaseSync(this.file,{readOnly:true,enableLoadExtension:false,timeout:30});
  this.db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY');
  this.versionQuery=this.db.prepare('PRAGMA data_version');
  this.routes=this.db.prepare('SELECT value FROM settings WHERE key=? AND length(value)<=16384 LIMIT 2');
  this.panels=this.db.prepare("SELECT value FROM settings WHERE scope='atom' AND key=? AND length(value)<=1048576");
  this.identity=st.ino;
 }
 read(force=false){
  const now=Date.now();
  if(!force&&this.cached&&now-this.readAt>=0&&now-this.readAt<180)return this.cached;
  try{
   const st=fs.lstatSync(this.file,{bigint:true});
   if(!st.isFile()||st.isSymbolicLink()||st.nlink>1n)throw Error('state');
   if(this.db&&st.ino!==this.identity)this.close();
   if(!this.db)this.open(st);
   const v=this.versionQuery.get().data_version;
   if(!force&&v===this.version&&this.cached){this.readAt=now;return this.cached}
   // Multiple owners with different last-route records are ambiguous.
   const rows=this.routes.all(routeKey);
   let result=rows.length===1?parseRoute(rows[0].value):empty();
   if(result.id){
    const row=this.panels.get('thread-tab-routes-v1:'+result.id);
    if(row)Object.assign(result,parseTabs(row.value,this.origin));
   }
   this.version=v;this.readAt=now;this.cached=result;
   return result;
  }catch{
   this.close();this.readAt=now;this.cached=empty();return this.cached;
  }
 }
}
module.exports={Desktop,parseRoute,parseTabs};
