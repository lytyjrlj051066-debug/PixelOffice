'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {Desktop}=require('../bridge/desktop.cjs');
module.exports=function routes(test){
 const file=path.join(test.tmp,'.codex-global-state.sqlite');
 const writer=new DatabaseSync(file);
 writer.exec('CREATE TABLE settings(scope TEXT,key TEXT,value TEXT,PRIMARY KEY(scope,key)) WITHOUT ROWID');
 const set=writer.prepare('INSERT OR REPLACE INTO settings VALUES(?,?,?)');
 const route=(where,owner='one')=>set.run(owner,'desktop-last-route-v1',JSON.stringify(where));
 const chat=id=>route({route:'/local/'+id});
 function tab(id,extra={},url='http://127.0.0.1:17641/'){
  set.run('atom','thread-tab-routes-v1:'+id,JSON.stringify({
   routes:[{kind:'browser',params:{restoreUrl:url},tabId:'demo'}],
   topology:{right:{open:true,tabIds:['demo'],activeTabId:'demo'},layoutMode:'split',tabsHidden:false,...extra}
  }));
 }
 const desktop=new Desktop(test.config.root);
 test.config.desktop=desktop;
 return {file,writer,route,chat,tab,desktop,close(){
  desktop.close();writer.close();fs.unlinkSync(file);
 }};
};
