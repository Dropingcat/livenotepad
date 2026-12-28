import test from 'node:test'
import assert from 'node:assert/strict'
import { checkScope } from '../scripts/preview-scope.mjs'

test('preview accepts only deployable assets',()=>{
  assert.equal(checkScope(['preview/index.html','preview/sw.js','preview/js/app.js','preview/icons/icon-192.png','preview/css/paper.css','preview/manifest.webmanifest']),true)
  assert.throws(()=>checkScope([]))
  for(const path of ['index.html','preview/../index.html','preview//index.html','preview\\sw.js','preview/.env','preview/js/secrets.js','preview/js/auth-token.js','preview/notes.json']) {
    assert.throws(()=>checkScope(['preview/sw.js',path]),path)
  }
})
