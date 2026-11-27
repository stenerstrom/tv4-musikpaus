// Mock of YouTube's player API with fake time, for the musikpaus page (tv4-musikpaus/index.html).
// What the TV showed 2026-11-27 is built in as rules:
//  - a player made on a list plays that list; it is ready `mainReady` ms after it is made;
//  - loadPlaylist()/cuePlaylist() on an existing player must never be used (the TV drops the first one);
//  - the playlist is read in a frame of its own (?read=PL…), which answers with a message
//    `readerReady` + `visible` ms after it is put in the page, if it is still there;
//  - the page makes one YT player at a time, and none besides the playing one.
//   node listtest7.cjs path/to/index.html
const vm=require('vm'),fs=require('fs'),assert=require('assert');
const s=fs.readFileSync(process.argv[2],'utf8');const js=s.split('<script>')[1].split('</script>')[0];
new vm.Script(js);
if (/=>|\blet\b|\bconst\b|`/.test(js.replace(/\/\/.*$/gm,''))) throw new Error('not ES5');
const mk=(p,n)=>{const a=[];for(let i=1;i<=n;i++)a.push((p+i+'xxxxxxxxxxx').slice(0,11));return a;};
const YT_LIST=mk('remote',12),KEY='musikpaus-spellista-PLMNyjK6oaivo';
function run(search,opt){
  opt=opt||{};const remoteList=opt.remote||YT_LIST;
  const log=[],store=opt.store||{},listeners={};let timers=[],queue=[],now=0,readers=0,liveReaders=0,live=null,mains=0,muted=null,volume=null;
  const later=(ms,f)=>queue.push({at:now+ms,f});
  const el=tag=>({tag,style:{},children:[],parentNode:null,contentWindow:{},src:'',id:''});
  const body={firstChild:null,insertBefore(){},appendChild(c){c.parentNode=body;
      if(c.tag==='iframe'){assert.ok(/^\/\?read=PLMNyjK6oaivo$/.test(c.src),'reader frame address: '+c.src);readers++;liveReaders++;log.push(['reader']);
        if(!opt.broken)later((opt.readerReady||1500)+(opt.visible||500),()=>{ if(c.parentNode)(listeners.message||[]).slice().forEach(f=>f({source:c.contentWindow,data:{from:'musikpaus-reader',list:'PLMNyjK6oaivo',ids:remoteList}})); });}},
    removeChild(c){c.parentNode=null;if(c.tag==='iframe'){liveReaders--;log.push(['readerGone']);}}};
  const win={location:{search,origin:'https://m',pathname:'/'},localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v},innerWidth:1920,innerHeight:1080,
    addEventListener:(t,f)=>{(listeners[t]=listeners[t]||[]).push(f)},removeEventListener:(t,f)=>{listeners[t]=(listeners[t]||[]).filter(x=>x!==f)},
    setInterval:(f,ms)=>{const t={f,ms,next:now+ms,repeat:true};timers.push(t);return t},clearInterval:t=>{timers=timers.filter(x=>x!==t)},
    setTimeout:(f,ms)=>{const t={f,ms,next:now+ms};timers.push(t);return t},clearTimeout:t=>{timers=timers.filter(x=>x!==t)},
    document:{getElementById:()=>null,createElement:tag=>el(tag),head:{appendChild(){}},body},URLSearchParams,Math,JSON,Number,Date,
    YT:{Player:function(target,o){
      assert.strictEqual(target,'player','only the playing player may be made in the page');assert.ok(!live,'the old player must be removed before a new one is made');
      assert.ok(o.videoId&&!o.playerVars.list,'the player starts on a video, never on a playlist');
      const p={list:[o.videoId].concat(o.playerVars.playlist.split(',')),state:-1,ready:false,gone:false,auto:!!o.playerVars.autoplay};mains++;log.push(['main',p.list.length+(p.auto?'▶':'')]);live=p;muted=!!o.playerVars.mute;
      const need=()=>{assert.ok(!p.gone,'command to a removed player');assert.ok(p.ready,'command before the player was ready');};
      const fire=n=>{p.state=n;o.events.onStateChange({data:n});};
      const api={cuePlaylist(){throw new Error('cuePlaylist on an existing player')},loadPlaylist(){throw new Error('loadPlaylist on an existing player')},
        getPlaylist:()=>p.list,getPlayerState:()=>p.state,setLoop(){},getVideoData:()=>({video_id:p.list[0],title:'t'}),unloadModule(){},
        playVideo(){need();if(p.state!==1){log.push(['play']);fire(1);}},pauseVideo(){need();if(p.state===1)fire(2);},seekTo(){},mute(){need();muted=true;},unMute(){need();muted=false;},setVolume(v){need();volume=v;},getVolume:()=>100,nextVideo(){need();p.list=p.list.slice(1).concat(p.list[0]);fire(1);},
        getPlaybackQuality:()=>'hd1080',getAvailableQualityLevels:()=>['hd1080'],destroy(){p.gone=true;if(live===p)live=null;log.push(['mainGone']);}};
      later(opt.mainReady||800,()=>{ if(p.gone)return; p.ready=true;p.state=5;o.events.onReady({target:api}); if(p.auto&&p.state!==1)fire(1); });
      return api; }}};
  win.parent={postMessage:m=>log.push(['msg:'+m.type])};win.window=win;
  vm.createContext(win);vm.runInContext(js,win);win.onYouTubeIframeAPIReady();
  const advance=ms=>{const end=now+ms;while(now<end){now+=50;
    queue.filter(q=>q.at<=now).forEach(q=>{queue=queue.filter(x=>x!==q);q.f();});
    timers.slice().forEach(t=>{ if(timers.indexOf(t)>=0&&!(t.repeat&&t.ms===1000)&&now>=t.next){ if(t.repeat)t.next+=t.ms; else timers=timers.filter(x=>x!==t); t.f(); } });}};
  const ready=()=>log.some(x=>x[0]==='msg:ready');
  return {log,store,advance,ready,untilReady(){let n=0;while(!ready()&&n++<600)advance(50);assert.ok(ready(),'never ready');},
    cmd:(c,x)=>(listeners.message||[]).slice().forEach(f=>f({data:Object.assign({to:'musikpaus',cmd:c},x||{})})),
    get current(){return live?live.list:[]},get state(){return live?live.state:null},get readers(){return readers},get liveReaders(){return liveReaders},get mains(){return mains},get muted(){return muted},get volume(){return volume}};
}
const mixed=(r,list)=>{list=list||YT_LIST;assert.deepStrictEqual(r.current.slice().sort(),list.slice().sort());assert.notDeepStrictEqual(r.current,list,'in the playlist\'s own order');};
const show=(label,r)=>console.log((label+':').padEnd(30),r.log.map(x=>x[0]+(x[1]!==undefined?'('+x[1]+')':'')).join(' '));
const saved=ids=>({[KEY]:JSON.stringify({ids:ids||YT_LIST})});
let r,store;
// 1. First time (nothing saved): the playlist is read first, then the player is made on a mixed list.
r=run('?wait=1&lista=lugn');r.untilReady();show('first time',r);mixed(r);assert.strictEqual(r.mains,1);assert.strictEqual(r.readers,1);assert.strictEqual(r.liveReaders,0);
assert.deepStrictEqual(JSON.parse(r.store[KEY]).ids,YT_LIST);assert.strictEqual(r.state,5);
r.cmd('play');assert.strictEqual(r.state,1);assert.strictEqual(r.muted,false);r.advance(20000);mixed(r);assert.strictEqual(r.mains,1);assert.strictEqual(r.readers,1);assert.ok(r.store['musikpaus-spelade-lugn']);
// 2. Next time: the saved copy is used at once; the playlist is read again and nothing changes.
store=r.store;r=run('?wait=1&lista=lugn',{store});r.advance(900);assert.ok(r.ready(),'ready as fast as the party list');r.advance(9000);show('saved copy',r);mixed(r);assert.strictEqual(r.mains,1);assert.strictEqual(r.readers,1);assert.strictEqual(r.liveReaders,0);
// 3. Songs were added on YouTube: they are in before the music starts...
store=saved(YT_LIST.slice(0,10));r=run('?wait=1&lista=lugn',{store});r.advance(900);assert.strictEqual(r.current.length,10);r.advance(9000);show('two new songs',r);mixed(r);assert.strictEqual(r.mains,2);assert.strictEqual(r.state,5);
assert.strictEqual(JSON.parse(store[KEY]).ids.length,12);r.cmd('play');assert.strictEqual(r.state,1);
// ...unless the music already plays: then they come next time.
store=saved(YT_LIST.slice(0,10));r=run('?wait=1&lista=lugn',{store});r.advance(900);r.cmd('play');r.advance(9000);show('new songs, already playing',r);assert.strictEqual(r.current.length,10);assert.strictEqual(r.state,1);assert.strictEqual(r.mains,1);assert.strictEqual(JSON.parse(store[KEY]).ids.length,12);
// 'play' at any moment around the restart still starts the music, with sound.
for(let at=850;at<=6000;at+=150){store=saved(YT_LIST.slice(0,10));r=run('?wait=1&lista=lugn',{store});r.advance(at);r.cmd('play');r.advance(14000);assert.strictEqual(r.state,1,'play at '+at);assert.strictEqual(r.muted,false,'sound, play at '+at);}
// 4. The playlist cannot be read: the built-in list the first time, the saved copy later.
r=run('?wait=1&lista=lugn',{broken:true});r.advance(14900);assert.ok(!r.ready());r.untilReady();show('unreadable, first time',r);assert.strictEqual(r.current.length,49);assert.strictEqual(r.liveReaders,0);r.cmd('play');assert.strictEqual(r.state,1);
store=saved();r=run('?wait=1&lista=lugn',{store,broken:true});r.advance(900);assert.ok(r.ready());r.advance(18000);mixed(r);assert.strictEqual(r.liveReaders,0);assert.strictEqual(r.mains,1);
// 5. Green button before the music: the player is made again on the calm list.
r=run('?wait=1');r.advance(900);assert.ok(r.ready());assert.strictEqual(r.readers,0);r.cmd('list',{name:'lugn'});r.advance(1300);assert.strictEqual(r.current.length,49);assert.strictEqual(r.state,5);assert.strictEqual(r.readers,0);r.advance(12000);show('fest->lugn, nothing saved',r);mixed(r);assert.strictEqual(r.state,5);r.cmd('play');assert.strictEqual(r.state,1);
store=saved();r=run('?wait=1',{store});r.advance(900);r.cmd('list',{name:'lugn'});r.advance(14000);show('fest->lugn, saved copy',r);mixed(r);assert.strictEqual(r.mains,2);assert.strictEqual(r.state,5);
// 6. Green and red while the music plays: the new list plays, with sound, each time.
store=saved();r=run('?wait=1',{store});r.advance(900);r.cmd('play');assert.strictEqual(r.state,1);r.cmd('list',{name:'lugn'});assert.strictEqual(r.state,-1);r.advance(2000);show('playing fest->lugn',r);mixed(r);assert.strictEqual(r.state,1);assert.strictEqual(r.muted,false);assert.strictEqual(r.volume,100);
r.advance(9000);assert.strictEqual(r.mains,2);r.cmd('list',{name:'fest'});r.advance(3000);assert.strictEqual(r.current.length,39);assert.strictEqual(r.state,1);r.cmd('list',{name:'lugn'});r.advance(3000);mixed(r);assert.strictEqual(r.state,1);assert.strictEqual(r.readers,1,'read once per page load');assert.strictEqual(r.mains,4);
// muted pages stay muted
r=run('?wait=1&mute=1',{store:saved()});r.advance(900);r.cmd('play');r.cmd('list',{name:'lugn'});r.advance(3000);assert.strictEqual(r.state,1);assert.strictEqual(r.muted,true);
// 7. Commands while the player is being made again: play is remembered, pause takes it back, double presses are fine.
r=run('?wait=1',{store:saved()});r.advance(900);r.cmd('list',{name:'lugn'});r.cmd('play');r.cmd('next');r.cmd('fade',{volume:0,ms:500});r.advance(3000);assert.strictEqual(r.state,1);mixed(r);
r=run('?wait=1',{store:saved()});r.advance(900);r.cmd('list',{name:'lugn'});r.cmd('play');r.cmd('pause');r.advance(15000);assert.strictEqual(r.state,5);mixed(r);
r=run('?wait=1',{store:saved()});r.advance(900);r.cmd('play');r.cmd('list',{name:'lugn'});r.advance(200);r.cmd('list',{name:'fest'});r.advance(200);r.cmd('list',{name:'lugn'});r.advance(4000);show('three quick presses',r);assert.strictEqual(r.state,1);mixed(r);
r=run('?wait=1&lista=lugn');r.advance(300);r.cmd('list',{name:'fest'});r.advance(9000);show('red before first read done',r);assert.strictEqual(r.current.length,39);assert.strictEqual(r.liveReaders,0);r.cmd('play');assert.strictEqual(r.state,1);
r=run('?wait=1&lista=lugn');r.cmd('play');r.advance(9000);assert.strictEqual(r.state,1,'play before anything exists');mixed(r);
// 8. The first song varies.
const firsts=new Set();for(let i=0;i<20;i++){const x=run('?wait=1&lista=lugn',{store:saved()});x.untilReady();mixed(x);firsts.add(x.current[0]);}
console.log('different first songs in 20 loads:',firsts.size);assert.ok(firsts.size>=5);
// 9. No wait: plays by itself. Party list: one player, no reading.
r=run('?lista=lugn');r.advance(9000);show('no wait',r);mixed(r);assert.strictEqual(r.state,1);
r=run('?wait=1');r.advance(9000);show('fest',r);assert.strictEqual(r.current.length,39);assert.deepStrictEqual(r.log.map(x=>x[0]),['main','msg:ready']);r.cmd('play');assert.strictEqual(r.state,1);assert.strictEqual(r.muted,false);
r=run('?wait=1&w=1280');r.advance(1000);assert.ok(r.ready());
// 10. Reader mode (?read=PL…): cues the playlist in its own player and answers the framing page.
{ const posted=[],timers=[];let made=null;
  const win={location:{search:'?read=PLMNyjK6oaivo',origin:'https://m',pathname:'/'},setInterval:(f,ms)=>{timers.push(f);return f},clearInterval:f=>{const i=timers.indexOf(f);if(i>=0)timers.splice(i,1)},setTimeout(){},clearTimeout(){},
    addEventListener(){},document:{getElementById:()=>null,createElement:()=>({}),head:{appendChild(){}},body:{appendChild(){}}},URLSearchParams,Math,JSON,Number,Date,localStorage:{getItem:()=>null,setItem(){}},
    YT:{Player:function(target,o){made={target,o};return {getPlaylist:()=>made.list||[]}}}};
  win.parent={postMessage:(m,origin)=>posted.push([m,origin])};win.window=win;vm.createContext(win);vm.runInContext(js,win);win.onYouTubeIframeAPIReady();
  assert.strictEqual(made.o.playerVars.list,'PLMNyjK6oaivo');assert.strictEqual(made.o.playerVars.autoplay,0);assert.ok(!('videoId' in made.o));
  made.o.events.onReady({});timers.slice().forEach(f=>f());assert.strictEqual(posted.length,0);made.list=YT_LIST.concat(['bad id']);timers.slice().forEach(f=>f());
  assert.strictEqual(JSON.stringify(posted),JSON.stringify([[{from:'musikpaus-reader',list:'PLMNyjK6oaivo',ids:YT_LIST},'https://m']]));assert.strictEqual(timers.length,0);
  console.log('reader mode:                   answers',posted[0][0].ids.length,'ids to its own origin'); }
console.log('ALL OK');
