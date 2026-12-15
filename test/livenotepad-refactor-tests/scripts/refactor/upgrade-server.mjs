// Local same-origin release switcher; NEVER expose publicly. Node 22.
import http from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {verifyRelease} from './check-release.mjs';
const [a,b]=process.argv.slice(2);
if(!a||!b) throw Error('Usage: node scripts/refactor/upgrade-server.mjs path/to/A/www path/to/B/www');
const roots={A:await realpath(a),B:await realpath(b)};
const ma=await verifyRelease(roots.A),mb=await verifyRelease(roots.B);
if(ma.buildId===mb.buildId) throw Error('Distinct buildId required');
let state='A'; const broken=process.env.LN_BROKEN_ASSET||'js/app.js';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  res.setHeader('Cache-Control','no-store');
  if(path==='/__release' && req.method==='POST'){
    try{let body='';for await(const chunk of req){body+=chunk;if(body.length>1024)throw Error('too large');}const next=JSON.parse(body).state;if(!['A','B','B-broken'].includes(next))throw Error('bad state');state=next;res.end(state);}catch{res.writeHead(400).end('bad request');}return;
  }
  try{
    const name=decodeURIComponent(path).replace(/^\/+/, '')||'index.html';
    const current=state==='A'?'A':'B';
    if(state==='B-broken'&&name===broken){res.writeHead(503).end('injected failure');return;}
    let file;
    for(const dir of [roots[current],roots[current==='A'?'B':'A']]){
      // Secondary lookup only for content-addressed paths unique to older releases.
      if(dir!==roots[current]&&!/[a-f0-9]{8,}/i.test(name))continue;
      try{const p=await realpath(resolve(dir,name));if(!p.startsWith(dir+sep))throw Error('outside root');file=await readFile(p);break;}catch{}
    }
    if(!file){res.writeHead(404).end('not found');return;}
    res.setHeader('Content-Type',types[extname(name)]||'application/octet-stream');res.end(file);
  }catch{res.writeHead(400).end('bad request');}
});
server.listen(4173,'127.0.0.1',()=>console.log('Upgrade fixture: http://127.0.0.1:4173/; POST /__release'));
