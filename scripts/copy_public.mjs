// Serve only the named releases, even when local source material is present.
import { cpSync, readFileSync, readdirSync } from 'node:fs';

const released = new Set([
  'manifest.webmanifest', 'icons/apple-touch-icon.png', 'icons/icon-192.png',
  'icons/icon-512.png', 'icons/icon.svg', 'data/vault/catalog.json',
  ...['index','vol1','vol2','vol3','vol4','vol5','vol6'].map(id=>'data/curriculum/'+id+'.json'),
  ...['cards','contrast','drills','theaters'].map(id=>'data/v4/'+id+'.json'),
  ...['spx_5m','ndx_5m','xau_15m','eur_15m','btc_15m','spx_1d','ndx_1d','xau_1d','btc_1d','eur_1h']
    .map(id=>'data/markets/'+id+'.json'),
]);
for (const path of released) cpSync('public/'+path,'dist/'+path);

const generated = /^(?:index\.html|registerSW\.js|sw\.js|workbox-[\w-]+\.js|assets\/[\w-]+\.(?:css|js))$/;
const privateMarker = /(?:[A-Z]:[\\/](?:Users|价格行为)|价格行为伴读工程|资料检索\.sqlite|PA训练工程索引|\.(?:srt|mkv|ass|mp4|pdf)\b|-->\s*\d\d:\d\d:\d\d)/i;
let count = 0;
for (const file of readdirSync('dist',{recursive:true})) {
  const path = file.replaceAll('\\','/');
  if (['data','assets','icons','data/curriculum','data/markets','data/v4','data/vault'].includes(path)) continue;
  if (!released.has(path) && !generated.test(path)) throw Error('Unexpected release file: '+path);
  if (!path.endsWith('.png') && privateMarker.test(readFileSync('dist/'+path,'utf8')))
    throw Error('Possible local source reference: '+path);
  count++;
}
console.log('Release inventory and local source markers checked: '+count+' files.');
