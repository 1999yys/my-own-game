import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.GAME_PORT || 3210);
const origin = 'http://127.0.0.1:' + port;
mkdirSync(resolve(root,'data'), {recursive:true});
const db = new DatabaseSync(process.env.GAME_DB || resolve(root,'data/game.sqlite'));
db.exec('CREATE TABLE IF NOT EXISTS saves(id INTEGER PRIMARY KEY, version INTEGER NOT NULL, body TEXT NOT NULL)');
const files = {'civic.js':'text/javascript','town.js':'text/javascript','town.png':'image/png','atlas0.png':'image/png','atlas1.png':'image/png','atlas2.png':'image/png','post.png':'image/png','districts.js':'text/javascript','hall.png':'image/png','world.js':'text/javascript','index.html':'text/html','game.js':'text/javascript','scene.css':'text/css','yard.svg':'image/svg+xml','qixia-town-map.png':'image/png'};

function inventory(s){
  return {study:0,book:false,lessonDay:0,inspected:false,reportDay:0,pledged:false,rouge:0,mint:0,away:false,day:1,coins:12,buns:0,greens:false,picked:false,checked:false,water:false,...s};
}
function apply(s, action) {
  switch(action) {
    case 'study': if(s.lessonDay===s.day)return false;s.lessonDay=s.day;s.study++;break;
    case 'borrow': if(s.book)return false;s.book=true;break;
    case 'giveBack': if(!s.book)return false;s.book=false;break;
    case 'inspect': s.inspected=true;break;
    case 'report': if(!s.inspected||s.reportDay)return false;s.reportDay=s.day;break;
    case 'pawn': if(s.pledged)return false;s.coins+=5;s.pledged=true;break;
    case 'redeem': if(!s.pledged||s.coins<5)return false;s.coins-=5;s.pledged=false;break;
    case 'rouge': if(s.coins<4)return false;s.coins-=4;s.rouge++;break;
    case 'mint': if(s.coins<1)return false;s.coins--;s.mint++;break;
    case 'sleep': if(s.meal!=='none')return false;s.day++;s.ate=s.picked=false;break;
    case 'pick': if(s.picked||s.greens)return false;s.picked=s.greens=true;break;
    case 'sell': if(!s.greens)return false;s.greens=false;s.coins+=6;break;
    case 'bun': if(s.coins<2)return false;s.coins-=2;s.buns++;break;
    case 'snack': if(!s.buns)return false;s.buns--;break;
    case 'water': s.water=true;break;
    case 'check': s.checked=true;break;
    case 'ride': if(s.away||s.coins<3)return false;s.coins-=3;s.away=true;break;
    case 'return': if(!s.away)return false;s.away=false;break;
    case 'breakfast': s.ate = true; break;
    case 'visit': s.visits++; break;
    case 'listen': s.rumor = true; break;
    case 'order': if(s.meal !== 'none') return false; s.meal='ordered'; break;
    case 'eat': if(s.meal !== 'ordered') return false; s.meal='served'; break;
    case 'pay': if(s.meal !== 'served') return false; s.paid=true; s.meal='none'; break;
    case 'leave': s.meal='none'; break;
    default: return false;
  }
  return true;
}

createServer(async (req,res)=>{
  const send = (status,data) => {
    res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify(data));
  };
  try {
    if(req.headers.host !== '127.0.0.1:'+port) return send(403,null);
    const path = req.url;
    if(req.method==='GET'){
      if(path==='/api/saves') return send(200,db.prepare("SELECT id,json_extract(body,'$.name') name FROM saves ORDER BY id DESC").all());
      const file = path==='/'?'index.html':path.slice(1);
      if(!Object.hasOwn(files,file)) return send(404,null);
      res.setHeader('Content-Type',files[file]+'; charset=utf-8');
      return res.end(readFileSync(resolve(root,'public',file)));
    }
    if(req.method!=='POST'||path!=='/api/action'||req.headers.origin!==origin||req.headers['content-type']!=='application/json') return send(403,null);
    let raw='';
    req.setEncoding('utf8');
    for await(const chunk of req){raw+=chunk;if(raw.length>2048)return send(413,null)}
    const {id,version,action,name,avatar}=JSON.parse(raw)||{};
    if(action==='create'){
      if(typeof name!=='string'||!name.trim()||name.length>8||!['🧑🏻‍🌾','👦🏻','👧🏻'].includes(avatar))return send(400,null);
      const s=inventory({name,avatar,ate:false,visits:0,meal:'none',paid:false,rumor:false});
      const result=db.prepare('INSERT INTO saves(version,body) VALUES(0,?)').run(JSON.stringify(s));
      return send(201,{...s,id:result.lastInsertRowid,version:0});
    }
    if(!Number.isSafeInteger(id))return send(400,null);
    const row=db.prepare('SELECT * FROM saves WHERE id=?').get(id);
    if(!row)return send(404,null);
    const s=inventory(JSON.parse(row.body));
    if(action==='load')return send(200,{...s,id,version:row.version});
    if(version!==row.version||!apply(s,action))return send(409,null);
    const result=db.prepare('UPDATE saves SET body=?,version=version+1 WHERE id=? AND version=?').run(JSON.stringify(s),id,version);
    if(!result.changes)return send(409,null);
    send(200,{...s,id,version:version+1});
  }catch(e){console.error(e);send(e instanceof SyntaxError?400:500,null)}
}).listen(port,'127.0.0.1',()=>console.log(origin));







