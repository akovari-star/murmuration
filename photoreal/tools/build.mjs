import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
// Run from the project folder: node photoreal/tools/build.mjs
const bundle=file=>execFileSync(process.env.ESBUILD||'node_modules/.bin/esbuild',[file,'--bundle','--minify','--target=es2022','--legal-comments=inline'],{encoding:'utf8',maxBuffer:24e6})
const texture=name=>'data:image/jpeg;base64,'+read('photoreal/assets/'+name+'.jpg').toString('base64')
const js=bundle('photoreal/src/main.js'),worker=bundle('src/worker.js')
const html=read('src/template.html','utf8')
 .replace('/* style */',()=>read('src/style.css','utf8').replace('@poster',()=>texture('poster')).replace('@portrait',()=>texture('portrait')))
 .replace('</head>',()=>'<!-- '+read('vendor/LICENSE','utf8')+' -->\n</head>')
 .replace('/* app */',()=>('const WORKER='+JSON.stringify(worker)+';\n'+js).replace(/<\/script/gi,'<\\/script'))
write('Murmuration-photoreal.html',html)
// Served next to the original edition, at /photoreal/.
mkdirSync('dist/photoreal',{recursive:true})
write('dist/photoreal/index.html',html)
console.log('Built Murmuration-photoreal.html',Math.round(Buffer.byteLength(html)/1024)+' KiB')
