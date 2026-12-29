// Build-time derivatives of existing, reviewed brand and editorial assets.
import {mkdir} from 'node:fs/promises';
import sharp from 'sharp';
const dir='public/images/';
await mkdir(dir+'share',{recursive:true});
for(const [slug,asset,anchor] of [
  ['living-room','living-room','centre'],['lighting','living-room','north'],
  ['bedroom','bedroom','centre'],['entryway','entryway','centre'],['quiz','entryway','south'],
]) {
  await sharp(dir+'editorial/'+asset+'-1200.webp').resize(1200,630,{position:anchor,fit:'cover'})
    .jpeg({quality:87,mozjpeg:true}).toFile(dir+'share/'+slug+'.jpg');
}
await sharp(dir+'flowhome-favicon.png').resize(64,64,{fit:'contain',background:'#00000000'})
  .png({compressionLevel:9}).toFile(dir+'mark-64.png');
