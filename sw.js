'use strict';
// Change VERSION whenever any of the app files change.
const VERSION='v6.1';
const PREFIX='tw-big-two:'+self.registration.scope+':';
const CACHE=PREFIX+VERSION;
const FILES=['./','./index.html','./style.css','./rules.js','./app.js','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>{event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(FILES.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'})));await self.skipWaiting();})());});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);await self.clients.claim();})());});
self.addEventListener('fetch',event=>{const req=event.request,url=new URL(req.url);if(req.method!=='GET'||!url.href.startsWith(self.registration.scope))return;const path=new URL(self.registration.scope);if(req.mode==='navigate'&&(url.pathname===path.pathname||url.pathname===new URL('index.html',path).pathname)){event.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(new URL('index.html',path))||await fetch(req);})());return;}if(FILES.some(f=>new URL(f,path).pathname===url.pathname)){event.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(req,{ignoreSearch:true})||await fetch(req);})());}});
