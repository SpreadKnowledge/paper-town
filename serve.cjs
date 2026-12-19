'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const { setTimeout: pause } = require('node:timers/promises');

const root = __dirname;
const signature = createHash('sha256').update(fs.realpathSync(root)).digest('hex').slice(0,24);
const port = Number(process.env.PAPER_TOWN_PORT || 4286);
const host = '127.0.0.1';
const endpoint = 'http://' + host + ':' + port + '/';
const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.json':'application/json', '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg', '.jpeg':'image/jpeg',
  '.svg':'image/svg+xml', '.ico':'image/x-icon', '.woff2':'font/woff2'
};

function serve() {
  const server = http.createServer((req, res) => {
    if (req.headers.host !== host + ':' + port) { res.writeHead(403).end(); return; }
    const target = req.url.split('?')[0];
    if (target === '/__paper-town-status' && req.method === 'GET') {
      res.writeHead(200, {'Content-Type':'text/plain', 'Cache-Control':'no-store'}).end(signature);
      return;
    }
    if (target === '/__paper-town-stop' && req.method === 'POST' && req.headers['x-paper-town-stop'] === signature) {
      res.writeHead(200, {Connection:'close'}).end('OK');
      server.close();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    let relative;
    try { relative = target === '/' ? 'index.html' : decodeURIComponent(target.slice(1)); }
    catch { res.writeHead(400).end(); return; }
    const parts = relative.split('/');
    const ext = path.extname(relative).toLowerCase();
    if (!Object.hasOwn(types,ext) || parts.some(p => !p || p.startsWith('.') || /[\\:\x00]/.test(p)) ||
        (parts.length > 1 && !['vendor','samples','assets'].includes(parts[0]))) {
      res.writeHead(404).end(); return;
    }
    const file = path.join(root,relative);
    fs.stat(file,(err,stat) => {
      if (err || !stat.isFile()) { res.writeHead(404).end(); return; }
      res.writeHead(200, {'Content-Type':types[ext], 'Content-Length':stat.size, 'Cache-Control':'no-cache',
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
      if (req.method === 'HEAD') { res.end(); return; }
      const source = fs.createReadStream(file);
      source.on('error',() => res.destroy());
      res.on('close',() => source.destroy());
      source.pipe(res);
    });
  });
  server.once('error',e => {
    console.error(e.code === 'EADDRINUSE' ? 'ポート ' + port + ' は使用中です。' : e.message);
    process.exitCode = 1;
  });
  server.listen(port,host,() => console.log('えのまち  ' + endpoint));
}

function request(route,stop = false) {
  return new Promise(resolve => {
    const req = http.request({host,port,path:route,method:stop ? 'POST' : 'GET',
      headers:stop ? {'x-paper-town-stop':signature} : {},timeout:800},res => {
      let data = '';
      res.setEncoding('utf8'); res.on('data',part => { if(data.length<100)data+=part; });
      res.on('end',() => resolve(data)); res.on('error',() => resolve(null));
    });
    req.on('timeout',() => req.destroy());
    req.on('error',() => resolve(null));
    req.end();
  });
}

async function openBrowser() {
  const command = process.platform === 'win32' ? 'rundll32.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler',endpoint] : [endpoint];
  const proc = spawn(command,args,{detached:true,stdio:'ignore',windowsHide:true});
  await new Promise((resolve,reject) => { proc.once('spawn',resolve); proc.once('error',reject); });
  proc.unref();
}

async function manage(action) {
  const probe = () => request('/__paper-town-status');
  let current = await probe();
  if (action === '--stop') {
    if (current === null) { console.log('えのまちは停止しています。'); return; }
    if (current !== signature) throw Error('このポートは別のアプリが使用しています。');
    if (await request('/__paper-town-stop',true) !== 'OK') throw Error('停止に失敗しました。');
    console.log('えのまちを停止しました。');
    return;
  }
  if (current === null) {
    const child = spawn(process.execPath,[__filename],{detached:true,stdio:'ignore',windowsHide:true});
    await new Promise((resolve,reject) => { child.once('spawn',resolve); child.once('error',reject); });
    child.unref();
    for (let attempt = 0; attempt < 45 && current === null; attempt++) {
      await pause(125);
      current = await probe();
    }
  }
  if (current !== signature) throw Error('ポート ' + port + ' でこのフォルダーのえのまちを開けません。使用中のアプリを確認してください。');
  await openBrowser();
  console.log(endpoint);
}

if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PAPER_TOWN_PORT の指定を確認してください。');
if (process.argv.length === 2) serve();
else if (['--open','--stop'].includes(process.argv[2])) {
  manage(process.argv[2]).catch(e => { console.error(e.message); process.exitCode = 1; });
} else { console.error('node serve.cjs [--open | --stop]'); process.exitCode = 1; }
