// Gắn dự án này với bảng tính riêng của người phụ trách nghiên cứu.
const HEADER = ['upload_id','owner_hash','image_id','revision','research_code','wound_code',
  'state','png_file_id','json_file_id','received_at','payload_hash'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BYTES = 12 * 1024 * 1024;
const properties = () => PropertiesService.getScriptProperties();

function restricted_(folder) {
  if (folder.isTrashed() || folder.getSharingAccess() !== DriveApp.Access.PRIVATE)
    throw Error('Cần thư mục đang hoạt động có quyền truy cập chung Hạn chế.');
  return folder;
}

function child_(root,name,id) {
  const matches = root.getFoldersByName(name);
  const target = matches.hasNext() ? matches.next() : null;
  if (matches.hasNext() || (id && (!target || target.getId() !== id)))
    throw Error('Kiểm tra thư mục bị trùng, đổi tên hoặc di chuyển: ' + name);
  return restricted_(target || root.createFolder(name));
}

function setupResearch() {
  const ui = SpreadsheetApp.getUi();
  const input = ui.prompt('Dán liên kết thư mục Google Drive của nhóm',ui.ButtonSet.OK_CANCEL);
  if (input.getSelectedButton() !== ui.Button.OK) return;
  const match = input.getResponseText().trim().match(/^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/);
  if (!match) throw Error('Liên kết thư mục không hợp lệ');
  const root = restricted_(DriveApp.getFolderById(match[1]));
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const props = properties();
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if ((props.getProperty('ROOT') && props.getProperty('ROOT') !== root.getId()) ||
        (props.getProperty('BOOK') && props.getProperty('BOOK') !== book.getId()))
      throw Error('Dự án đã gắn với kho khác. Hãy dùng bảng tính mới.');
    const index = book.getSheetByName('dataset_index') || book.insertSheet('dataset_index');
    if (!index.getLastRow()) index.appendRow(HEADER);
    if (index.getRange(1,1,1,HEADER.length).getValues()[0].join() !== HEADER.join()) throw Error('Sai tiêu đề dataset_index');
    index.setFrozenRows(1);
    const images = child_(root,'images',props.getProperty('IMAGES'));
    const labels = child_(root,'labels',props.getProperty('LABELS'));
    props.setProperties({ROOT:root.getId(), IMAGES:images.getId(), LABELS:labels.getId(), BOOK:book.getId()});
  } finally {
    lock.releaseLock();
  }
  ui.alert('Thư mục đã kết nối: ' + root.getUrl());
}

function doctorKey_() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt('Nhập mã tài khoản hiển thị trong Cài đặt của bác sĩ', ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return null;
  const id = answer.getResponseText().trim();
  if (!id || id.length > 160) throw Error('Mã tài khoản không hợp lệ');
  return 'DOCTOR_' + hash_(id);
}

function issueDoctorCode() {
  const key = doctorKey_();
  if (!key) return;
  const code = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g,'');
  properties().setProperty(key,hash_(code));
  SpreadsheetApp.getUi().alert('Gửi riêng mã này cho bác sĩ. Mã cũ đã hết hiệu lực.\n' + code);
}

function revokeDoctorCode() {
  const key = doctorKey_();
  if (key) properties().deleteProperty(key);
}

function hash_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,text,Utilities.Charset.UTF_8)
    .map(b => ('0'+(b & 255).toString(16)).slice(-2)).join('');
}

function reply_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    if (!e || !e.postData || e.postData.contents.length > 18 * 1024 * 1024) return reply_({error:'size'});
    const req = JSON.parse(e.postData.contents);
    if (typeof req.actor !== 'string' || !req.actor || req.actor.length > 160 ||
        typeof req.code !== 'string' || !/^[0-9a-f]{64}$/i.test(req.code)) return reply_({error:'auth'});
    const owner = hash_(req.actor);
    const props = properties();
    if (props.getProperty('DOCTOR_'+owner) !== hash_(req.code)) return reply_({error:'auth'});
    if (!props.getProperty('BOOK')) return reply_({error:'setup'});
    if (req.action === 'check') return reply_({ok:true,action:'check'});
    if (typeof req.id!=='string' || !UUID.test(req.id) || !['upload','withdraw'].includes(req.action)) return reply_({error:'invalid'});
    let png;
    if (req.action === 'upload') {
      if (!validLabel_(req.label) || req.consent !== true || typeof req.png !== 'string') return reply_({error:'invalid'});
      if (req.png.length > MAX_BYTES * 4/3) return reply_({error:'size'});
      png = Utilities.base64Decode(req.png);
      if (!validPng_(png,req.label)) return reply_({error:'invalid'});
    }
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) return reply_({error:'busy'});
    try {
      if (props.getProperty('DOCTOR_'+owner) !== hash_(req.code)) return reply_({error:'auth'});
      const sheet = SpreadsheetApp.openById(props.getProperty('BOOK')).getSheetByName('dataset_index');
      const result = receive_(sheet,owner,req,png);
      SpreadsheetApp.flush();
      return reply_(result);
    } finally {
      lock.releaseLock();
    }
  } catch {
    return reply_({error:'storage'});
  }
}

function polygon_(points) {
  return Array.isArray(points) && points.length >= 3 && points.every(p => Array.isArray(p) &&
    p.length===2 && p.every(v => Number.isFinite(v) && v>=0 && v<=1));
}

function fields_(record, allowed) {
  return record && typeof record==='object' && !Array.isArray(record) &&
    Object.keys(record).every(k => allowed.includes(k));
}

function validLabel_(l) {
  if (!fields_(l,['schema','image_id','revision','subject_code','wound_code','image_width','image_height',
    'image_type','quality','confidence','outline','outline_source','traits','tissue_state','tissue_label_version',
    'tissue_confirmed_version','tissue_regions','area_reference_cm2','automatic_area_cm2','model_version','criteria'])) return false;
  if (l.criteria !== null && (!fields_(l.criteria,['version','results']) || !Number.isInteger(l.criteria.version) ||
      !Array.isArray(l.criteria.results) || !l.criteria.results.every(r =>
        fields_(r,['criterionId','status','value','source']) && typeof r.criterionId==='string' &&
        (Array.isArray(r.value) ? r.value : [r.value]).every(v => v===null ||
          ['boolean','number'].includes(typeof v) || (typeof v==='string' && v.length<=128))))) return false;
  if (typeof l.subject_code!=='string' || typeof l.wound_code!=='string' || typeof l.image_id!=='string') return false;
  if (!l || l.schema !== 1 || !UUID.test(l.image_id) || !Number.isSafeInteger(l.revision) || l.revision<1 ||
      !/^RS-[A-Za-z0-9_-]{1,64}$/.test(l.subject_code) || !/^VT-?[0-9]+$/.test(l.wound_code) ||
      l.quality!=='pass' || !polygon_(l.outline) || !['certain','uncertain'].includes(l.confidence) ||
      !['baseline','follow_up','post_session','data_collection'].includes(l.image_type)) return false;
  const traits = ['granulation','necrosis','exudate','periwound','infection'];
  if (!fields_(l.traits,traits) || !traits.every(k=>['none','low','medium','high'].includes(l.traits[k]))) return false;
  if (![l.area_reference_cm2,l.automatic_area_cm2].every(v=>v===null || (Number.isFinite(v) && v>=0))) return false;
  if (l.tissue_regions !== null && (!Array.isArray(l.tissue_regions) || l.tissue_state!=='confirmed' ||
      !l.tissue_regions.every(r => fields_(r,['region_id','tissue_code','polygon']) && ['granulation','slough','epithelial','necrotic'].includes(r.tissue_code) && polygon_(r.polygon)))) return false;
  return JSON.stringify(l).length < 512000;
}

function validPng_(bytes,l) {
  if (bytes.length < 45 || ![137,80,78,71,13,10,26,10].every((v,i)=>(bytes[i]&255)===v)) return false;
  const int = i => ((bytes[i]&255)*16777216 + (bytes[i+1]&255)*65536 + (bytes[i+2]&255)*256 + (bytes[i+3]&255));
  if (!l.image_width || !l.image_height || int(16)!==l.image_width || int(20)!==l.image_height) return false;
  let data = false;
  for (let i=8; i+12<=bytes.length;) {
    const length = int(i);
    const kind = String.fromCharCode(bytes[i+4],bytes[i+5],bytes[i+6],bytes[i+7]);
    if ((i===8 && kind!=='IHDR') || ['eXIf','tEXt','iTXt','zTXt'].includes(kind)) return false;
    i += length+12;
    if (kind==='IDAT' && length>0) data=true;
    if (kind==='IEND') return data && length===0 && i===bytes.length;
  }
  return false;
}

// Tên chỉ do máy chủ tạo. Một lần gửi lại sau lỗi ghi giữa chừng sử dụng lại tệp đã có.
function file_(key,name,content,mime) {
  const props = properties();
  const root = restricted_(DriveApp.getFolderById(props.getProperty('ROOT')));
  const folder = restricted_(DriveApp.getFolderById(props.getProperty(key)));
  const parents = folder.getParents();
  if (!parents.hasNext() || parents.next().getId() !== root.getId()) throw Error('Sai thư mục lưu trữ');
  const files = folder.getFilesByName(name);
  if (files.hasNext()) return files.next().getId();
  return folder.createFile(Utilities.newBlob(content,mime,name)).getId();
}

function receive_(sheet,owner,req,png) {
  const hit = sheet.getRange(1,1,sheet.getLastRow(),1).createTextFinder(req.id).matchEntireCell(true).findNext();
  const row = hit ? hit.getRow() : sheet.getLastRow()+1;
  const range = sheet.getRange(row,1,1,HEADER.length);
  const old = hit ? range.getValues()[0] : [req.id,owner,'','','','','','','','',''];
  if (old[1]!==owner) return {error:'auth'};
  if (req.action==='withdraw') {
    old[6]='withdrawn';
    range.setValues([old]);
    return {ok:true,id:req.id,action:'withdraw'};
  }
  if (old[6]==='withdrawn') return {error:'withdrawn'};
  const l = req.label;
  const fingerprint = hash_(JSON.stringify(l) + ':' + req.png);
  if (old[10] && old[10]!==fingerprint) return {error:'conflict'};
  const base = l.image_id + '_v' + l.revision + '_' + req.id;
  const info = [req.id,owner,l.image_id,l.revision,l.subject_code,l.wound_code,'writing','','','',fingerprint];
  if (old[6]!=='complete') {
    range.setValues([info]);
    SpreadsheetApp.flush();
    info[7] = file_('IMAGES',base+'.png',png,'image/png');
    info[8] = file_('LABELS',base+'.json',JSON.stringify({...l,filename:base+'.png'}),'application/json');
    info[9] = new Date().toISOString();
    info[6] = 'complete';
    range.setValues([info]);
  }
  const result = old[6]==='complete' ? old : info;
  return {ok:true,action:'upload',id:req.id,pngId:result[7],jsonId:result[8],receivedAt:result[9]};
}
