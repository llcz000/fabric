// Only the local review server ships this worker. Ignore all non-fixture requests.
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!=='https://fabric-related-fixture.invalid'||event.request.destination!=='image')return;
 const sample=url.searchParams.get('sample');
 if(sample!=='a'&&sample!=='b')return;
 const asset=new URL(self.location.href).searchParams.get(sample);
 if(asset&&/^\/assets\/fabric-[ab]-[\w-]+\.webp$/.test(asset))event.respondWith(fetch(asset));
});
