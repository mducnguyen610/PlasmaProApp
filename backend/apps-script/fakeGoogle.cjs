// Chạy chính Code.gs với Drive, Sheets và khóa giả trong bộ nhớ. Không mở mạng.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const vm = require('node:vm');

module.exports = function fakeGoogle() {
  const digest = s => createHash('sha256').update(s).digest('hex');
  const code = 'a'.repeat(64);
  const props = new Map([['BOOK','book'],['IMAGES','images'],['LABELS','labels'],['DOCTOR_'+digest('doctor'),digest(code)]]);
  const rows = [['upload_id']];
  const files = new Map();
  let failOnce = true;
  const sheet = {
    getLastRow: () => rows.length,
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
    getFilesByName: name => ({ hasNext: () => files.has(name), next: () => files.get(name) }),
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
    PropertiesService: {getScriptProperties: () => ({getProperty:key => props.get(key)})},
    DriveApp: {getFolderById: () => folder},
    SpreadsheetApp: {openById: () => ({getSheetByName: () => sheet}), flush() {}},
    LockService: {getScriptLock: () => ({tryLock: () => true,releaseLock() {}})},
    Utilities: {
      DigestAlgorithm:{SHA_256:1}, Charset:{UTF_8:1},
      computeDigest: (_,value) => Array.from(Buffer.from(digest(value),'hex')),
      base64Decode: s => Array.from(Buffer.from(s,'base64')),
      newBlob: (content,mime,name) => ({content,mime,name}),
    },
  };
  vm.runInNewContext(readFileSync(join(__dirname,'Code.gs'),'utf8'),api);
  const send = body => api.doPost({postData:{contents:JSON.stringify({actor:'doctor',code,...body})}});
  return {send, files, rows};
};
