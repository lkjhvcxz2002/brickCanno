import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const html=read('preview.html'), roles=JSON.parse(read('data/characters.json')).characters, labels=JSON.parse(read('data/zh-TW.json'))
// 只驗證本包內的靜態預覽腳本，無排版與實機觸控。
class Element{
  dataset={}; style={setProperty(){}}
  children=[]
  append(b){this.children.push(b)}
  setAttribute(k,v){this[k]=v}
}
const elements=Object.fromEntries([...html.matchAll(/ id="(\w+)"/g)].map(m=>[m[1],new Element()]))
const nav=new Element(),document={createElement:()=>new Element(),body:new Element(),getElementById:id=>elements[id],querySelector:s=>s==='nav'?nav:null,querySelectorAll:s=>s==='nav button'?nav.children:[]}
const code=html.split('<script>')[1].split('</script>')[0]
runInNewContext(code+'\nglobalThis.serialized = JSON.stringify([roster,txt])',document.context={document},{timeout:1000})
test('離線預覽與兩份 JSON 同步',()=>{
 assert.deepEqual(JSON.parse(document.context.serialized),[roles,labels])
 assert.equal(nav.children.length,5)
 assert.equal(elements.name.textContent,labels.R01.name)
})
for(const id in roles)test(id+' 預覽切換與結算帶配對',()=>{
 nav.children.find(b=>b.dataset.id===id).onclick()
 assert.equal(nav.children.filter(b=>b['aria-pressed']).length,1)
 for(const k of ['name','skill','tip','description','tagline'])assert.equal(elements[k].textContent,labels[id][k])
 for(const k of ['portrait','mini'])assert.equal(elements[k].src,roles[id].portrait)
 for(const k of ['badge','icon'])assert.equal(elements[k].src,roles[id].icon)
 assert.ok(elements.hud.textContent && elements.feedback.textContent && elements.note.textContent)
})
