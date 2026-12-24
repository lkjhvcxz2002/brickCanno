import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {catalog} from '../dist/game/catalog.mjs';
import {pilotData} from '../dist/game/pilot-data.mjs';
import {artwork} from '../dist/assets/pilots/v2.mjs';

const dist = new URL('../dist/', import.meta.url);

export async function buildPreview(output) {
  const images={},cards={};
  for(const id of Object.keys(catalog)){
    const data=await readFile(new URL('assets/icons/cards/'+id+'.png',dist));
    cards[id]='data:image/png;base64,'+data.toString('base64');
  }
  for(const id of Object.keys(pilotData.characters)){
    for(const dir of ['icons','hud','portraits']){
      const icon=dir==='icons';
      const path='assets/pilots/'+dir+'/'+id+(icon?'.svg':'.png');
      images[path]='data:image/'+(icon?'svg+xml':'png')+';base64,'+(await readFile(new URL(path,dist))).toString('base64');
    }
  }
  for(const id of Object.keys(artwork)){
    const path='assets/pilots/v2/'+id+'.png';
    images[path]='data:image/png;base64,'+(await readFile(new URL(path,dist))).toString('base64');
  }
  const [html, css, orbCss, cabinCss, panelsCss, bundle] = await Promise.all([
    readFile(new URL('index.html', dist), 'utf8'),
    readFile(new URL('style.css', dist), 'utf8'),
    readFile(new URL('orbs.css', dist), 'utf8'),
    readFile(new URL('cabin.css', dist), 'utf8'),
    readFile(new URL('panels.css', dist), 'utf8'),
    build({
      entryPoints: [fileURLToPath(new URL('main.mjs', dist))],
      bundle: true,
      define:{CARD_IMAGES:JSON.stringify(cards),PILOT_IMAGES:JSON.stringify(images)},
      format: 'iife',
      charset: 'utf8',
      write: false
    })
  ]);
  const stylesheet = '<link rel="stylesheet" href="./style.css">';
  const entry = '<script type="module" src="./main.mjs"></script>';
  if (!html.includes(stylesheet) || !html.includes(entry)) {
    throw new Error('dist/index.html must reference style.css and main.mjs');
  }
  const script = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  let styles=[css,orbCss,cabinCss,panelsCss].join('\n');
  for(const [url,path] of styles.matchAll(/url\("\.\/(assets\/(?:orbs|ui|cannons)\/[\w-]+\.(?:svg|png))"\)/g)){
    const mime=path.endsWith('.svg')?'svg+xml':'png';
    const data=await readFile(new URL(path,dist));
    styles=styles.replaceAll(url,'url("data:image/'+mime+';base64,'+data.toString('base64')+'")');
  }
  const preview = html.replace(stylesheet, () => `<style>\n${styles}\n</style>`)
    .replace('<link rel="stylesheet" href="./cabin.css">','')
    .replace('<link rel="stylesheet" href="./panels.css">','')
    .replace('<link rel="stylesheet" href="./orbs.css">','')
    .replace(entry, () => `<script>\n${script}\n</script>`);
  await writeFile(output, preview);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const output = process.argv[2] ?? fileURLToPath(new URL('../P1-preview.html', import.meta.url));
  await buildPreview(output);
  console.log(output);
}
