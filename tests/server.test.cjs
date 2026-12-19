'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');

const execute = promisify(execFile);
const script = path.resolve(__dirname,'../serve.cjs');
async function temporaryPort() {
  const socket = http.createServer();
  socket.listen(0,'127.0.0.1');
  await once(socket,'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}

test('the local launcher serves the app and stops only its own server', async t => {
  const port = await temporaryPort();
  const env = {...process.env,PAPER_TOWN_PORT:String(port)};
  const child = spawn(process.execPath,[script],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  t.after(() => child.kill());
  await once(child.stdout,'data');
  const base = 'http://127.0.0.1:' + port;
  const main = await fetch(base + '/');
  assert.equal(main.status,200);
  assert.match(await main.text(),/えのまち/);
  assert.equal((await fetch(base+'/.git/config')).status,404);
  assert.equal((await fetch(base+'/serve.cjs')).status,404);
  assert.equal((await fetch(base+'/tests/server.test.cjs')).status,404);
  assert.equal((await fetch(base+'/__paper-town-stop',{method:'POST'})).status,405);
  const exit = once(child,'exit');
  await execute(process.execPath,[script,'--stop'],{env,windowsHide:true});
  assert.equal((await exit)[0],0);
});

test('a different app using the preferred port remains active and the launcher reports the conflict', async t => {
  const other = http.createServer((req,res) => res.end('another exhibit'));
  other.listen(0,'127.0.0.1'); await once(other,'listening');
  t.after(() => new Promise(resolve => other.close(resolve)));
  const port = other.address().port, env = {...process.env,PAPER_TOWN_PORT:String(port)};
  for (const action of ['--open','--stop']) {
    await assert.rejects(execute(process.execPath,[script,action],{env,windowsHide:true}),err => err.code === 1);
    assert.equal(await (await fetch('http://127.0.0.1:'+port)).text(),'another exhibit');
  }
});
