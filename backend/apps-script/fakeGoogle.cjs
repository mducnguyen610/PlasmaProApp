// Chạy chính Code.gs với Drive, Sheets và khóa giả trong bộ nhớ. Không mở mạng.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const vm = require('node:vm');

module.exports = function fakeGoogle() {
  const digest = s => createHash('sha256').update(s).digest('hex');
  const code = 'a'.repeat(64);
  const props = new Map([['DOCTOR_'+digest('doctor'),digest(code)]]);
  const rows = [];
  const children = new Map();
  let access = 'private';
  const root = {
    getId: () => 'test-root', getUrl: () => 'https://drive.google.com/drive/folders/test-root?usp=sharing',
    isTrashed: () => false, getSharingAccess: () => access,
    getFoldersByName(name) {
      let item = children.get(name);
      return {hasNext: () => !!item, next() {const found=item; item=null; return found;}};
    },
    createFolder(name) {
      const item = {...folder,getId: () => name};
      children.set(name,item);
      return item;
    },
  };
  const files = new Map();
  let failOnce = true;
  const sheet = {
    appendRow: row => rows.push(row), setFrozenRows() {}, getLastRow: () => rows.length,
    getRange(row) {
      return {
        createTextFinder(id) {
          return {
            matchEntireCell() { return this; },
            findNext() {
              const index = rows.findIndex(r => r[0] === id);
              return index === -1 ? null : {getRow: () => index+1};
            },
          };
        },
        getValues: () => [rows[row-1].slice()],
        setValues: ([v]) => { rows[row-1] = v.slice(); },
      };
    },
  };
  const folder = {
    isTrashed: () => false, getSharingAccess: () => access, getParents: () => ({hasNext: () => true,next: () => root}), getFilesByName: name => ({ hasNext: () => files.has(name), next: () => files.get(name) }),
    createFile(blob) {
      if (failOnce && blob.name.endsWith('.json')) {
        failOnce = false;
        throw Error('Injected JSON failure');
      }
      if (files.has(blob.name)) throw Error('Duplicate');
      const file = { ...blob, getId: () => blob.name };
      files.set(blob.name,file);
      return file;
    },
  };
  const api = {
    ContentService: { MimeType: {JSON:1}, createTextOutput: raw => ({ setMimeType: () => JSON.parse(raw) }) },
    PropertiesService: {getScriptProperties: () => ({getProperty:key => props.get(key),setProperties(obj) {for (const key in obj) props.set(key,obj[key]);}})},
    DriveApp: {Access:{PRIVATE:'private'},getFolderById: id => id===root.getId()?root:children.get(id)},
    SpreadsheetApp: {
      getUi: () => ({ButtonSet:{},Button:{OK:1},alert() {},prompt: () => ({getSelectedButton: () => 1,getResponseText:root.getUrl})}),
      getActiveSpreadsheet: () => ({getId: () => 'book', getSheetByName: () => sheet}),
      openById: () => ({getSheetByName: () => sheet}), flush() {}},
    LockService: {getScriptLock: () => ({waitLock() {}, tryLock: () => true,releaseLock() {}})},
    Utilities: {
      DigestAlgorithm:{SHA_256:1}, Charset:{UTF_8:1},
      computeDigest: (_,value) => Array.from(Buffer.from(digest(value),'hex')),
      base64Decode: s => Array.from(Buffer.from(s,'base64')),
      newBlob: (content,mime,name) => ({content,mime,name}),
    },
  };
  vm.runInNewContext(readFileSync(join(__dirname,'Code.gs'),'utf8'),api);
  const assert = require('node:assert/strict');
  access = 'anyone';
  assert.throws(() => api.setupResearch(), /Hạn chế/);
  assert.equal(children.size,0);
  access = 'private';
  api.setupResearch();
  const images = children.get('images');
  api.setupResearch();
  assert.equal(props.get('ROOT'),'test-root');
  assert.equal(children.size,2);
  assert.equal(children.get('images'),images);
  const send = body => api.doPost({postData:{contents:JSON.stringify({actor:'doctor',code,...body})}});
  return {send, files, rows};
};
