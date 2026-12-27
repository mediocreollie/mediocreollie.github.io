function createClient(){
 let user={id:'a',email:'sample@example.test'}, callback;
 const wines={j:[
 {id:'one',name:'Paperbark Hill Shiraz',grape:'Shiraz',region:'McLaren Vale',vintage:2022,photo_path:'j/portrait'},
 {id:'two',name:'Limestone Ridge Riesling',grape:'Riesling',vintage:2024,region:'Clare Valley',photo_path:'j/landscape'},
 {id:'fail',name:'Broken label photo',grape:'Pinot Noir',photo_path:'j/fail'},
 {id:'old',name:'Old Creek Grenache',vintage:2019,grape:'Grenache'},
 {id:'partial',name:'Notes-only second reviewer',grape:'Riesling'}],
 k:[{id:'other',name:'Other Journal bottle',photo_path:'k/other'}],public1:[]};
 const notes=[
 {wine_id:'one',reviewer_id:'a',score:91,notes:'Blackberry and pepper'},
 {wine_id:'two',reviewer_id:'a',score:92,notes:'Lime zest'},
 {wine_id:'two',reviewer_id:'b',score:89,notes:'Crisp finish'},
 {wine_id:'partial',reviewer_id:'a',score:92,notes:'Citrus'},
 {wine_id:'partial',reviewer_id:'b',score:null,notes:'Floral'}];
 const profiles=[{user_id:'a',display_name:'Alex'},{user_id:'b',display_name:'Sam'}];
 const ok=data=>({data,error:null});
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 window.fixtureCalls={};
 window.fixtureDelay=800;
 window.fixtureSwitchAccount=()=>{user={id:'b',email:'other@example.test'};callback('SIGNED_IN')};
 window.fixtureClock=ms=>{const n=Date.now();Date.now=()=>n+ms};
 const membership=['j','k'].map(id=>({journal_id:id,role:'owner',journals:{name:id==='j'?'Sample journal':'Other journal',visibility:'private'}}));
 const image=(path)=>{const portrait=path.includes('portrait');return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(portrait?'240 320':'400 240')+'"><rect width="100%" height="100%" fill="'+(portrait?'#755349':'#6f7654')+'"/><g transform="translate('+(portrait?'120 160':'200 120')+')"><ellipse cy="90" rx="51" ry="8" fill="#382f2b"/><path d="M-12 -89 H12 V-48 Q12 -41 29 -27 V84 Q29 92 21 92 H-21 Q-29 92 -29 84 V-27 Q-12 -41 -12 -48Z" fill="#262b25"/><rect x="-12" y="-94" width="24" height="23" rx="3" fill="#c18c69"/><rect x="-27" y="-7" width="54" height="54" fill="#f4e6c5"/><text text-anchor="middle" font-family="serif" font-size="6" y="11">'+(portrait?'PAPERBARK':'LIMESTONE')+'</text><path d="M-18 19 H18" stroke="#a67450"/><text text-anchor="middle" font-size="5" y="32" font-family="serif">'+(portrait?'SHIRAZ':'RIESLING')+'</text></g></svg>')};
 return {auth:{getUser:async()=>ok({user}),signOut:async()=>{user=null;callback?.('SIGNED_OUT');return ok(null)},onAuthStateChange:fn=>{callback=fn}},rpc:async()=>ok([]),
 storage:{from:()=>({createSignedUrl:async(path,ttl)=>{
 window.fixtureCalls[path]=(window.fixtureCalls[path]||0)+1;
 await pause(window.fixtureDelay);
 return path.endsWith('fail')?{error:{message:'Missing sample'}}:ok({signedUrl:image(path)});
 },getPublicUrl:path=>({data:{publicUrl:image(path)}})})},
 from(table){const eq={},ins={};const run=()=>{
 if(table==='profiles')return ok(profiles.filter(p=>!eq.user_id||p.user_id===eq.user_id));
 if(table==='journals')return ok([{id:'public1',name:'Public sample',visibility:'public'}]);
 if(table==='journal_members')return ok(eq.user_id?membership:profiles.map(p=>({user_id:p.user_id,role:'member',allow_member_edits:false,allow_member_creation:false})));
 if(table==='wines')return ok(wines[eq.journal_id]||[]);
 if(table==='wine_reviews')return ok(notes.filter(n=>ins.wine_id.includes(n.wine_id)));
 return ok([]);
 };const q={select:()=>q,eq:(k,v)=>{eq[k]=v;return q},in:(k,v)=>{ins[k]=v;return q},order:()=>q,maybeSingle:async()=>ok(run().data[0]),then:(yes,no)=>Promise.resolve(run()).then(yes,no)};return q;}
 };
}
