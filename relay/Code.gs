/**
 * Dream Payroll relay.
 * Deploy as a web app: execute as me, access anyone.
 * Script properties: RELAY_SECRET, ROOT_FOLDER_ID.
 *
 * A consumer Gmail account can send about 100 messages a day. When
 * MailApp.getRemainingDailyQuota() hits 0 this relay marks the rest deferred
 * so the runner can resume the next day. Five hundred messages a day needs
 * Google Workspace or Gmail API OAuth — Apps Script on a free Gmail account
 * cannot do that.
 */

function doPost(e) {
  try {
    var body = JSON.parse((e.postData && e.postData.contents) || '{}');
    var props = PropertiesService.getScriptProperties();
    if (!constantTimeEqual_(body.secret, props.getProperty('RELAY_SECRET'))) {
      return json_({ ok: false, error: 'unauthorized' });
    }
    if (body.action === 'ping') return json_({ ok: true, quota: MailApp.getRemainingDailyQuota() });
    if (body.action === 'upload') return json_(upload_(body.items || [], props.getProperty('ROOT_FOLDER_ID')));
    if (body.action === 'email') return json_(email_(body.items || []));
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Compare secrets without bailing out on the first different character. */
function constantTimeEqual_(a, b) {
  a = String(a || '');
  b = String(b || '');
  var n = Math.max(a.length, b.length);
  var diff = a.length ^ b.length;
  for (var i = 0; i < n; i++) {
    var ca = i < a.length ? a.charCodeAt(i) : 0;
    var cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0 && b.length > 0;
}

function folderAt_(root, path) {
  var cur = root;
  var parts = String(path || '').split('/');
  for (var i = 0; i < parts.length; i++) {
    var name = parts[i];
    if (!name || name === '.' || name === '..') continue;
    var it = cur.getFoldersByName(name);
    cur = it.hasNext() ? it.next() : cur.createFolder(name);
  }
  return cur;
}

function upload_(items, rootId) {
  if (!rootId) return { ok: false, error: 'ROOT_FOLDER_ID is not set' };
  var root = DriveApp.getFolderById(rootId);
  var results = [];
  for (var i = 0; i < items.length; i++) {
    try {
      var item = items[i] || {};
      if (!item.name || !item.base64) {
        results.push({ name: item.name || '', error: 'name and base64 are required' });
        continue;
      }
      var folder = folderAt_(root, item.folderPath);
      var existing = folder.getFilesByName(item.name);
      if (existing.hasNext()) {
        results.push({ name: item.name, fileId: existing.next().getId(), existed: true });
        continue;
      }
      var blob = Utilities.newBlob(Utilities.base64Decode(item.base64), 'application/pdf', item.name);
      var file = folder.createFile(blob);
      results.push({ name: item.name, fileId: file.getId(), existed: false });
    } catch (err) {
      results.push({ name: (items[i] && items[i].name) || '', error: String(err && err.message || err) });
    }
  }
  return { ok: true, results: results };
}

function email_(items) {
  var quota = MailApp.getRemainingDailyQuota();
  var results = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    if (quota <= 0) {
      results.push({ ok: false, deferred: true, error: 'quota' });
      continue;
    }
    try {
      if (!item.to) throw new Error('missing recipient');
      var blob;
      if (item.driveFileId) blob = DriveApp.getFileById(item.driveFileId).getBlob();
      else if (item.base64) blob = Utilities.newBlob(Utilities.base64Decode(item.base64), 'application/pdf', item.filename || 'payslip.pdf');
      else throw new Error('attachment missing');
      blob.setName(item.filename || blob.getName() || 'payslip.pdf');
      MailApp.sendEmail({
        to: item.to,
        subject: item.subject || 'Salary slip',
        htmlBody: item.html || '<p>Salary slip attached.</p>',
        attachments: [blob]
      });
      quota = MailApp.getRemainingDailyQuota();
      results.push({ ok: true });
    } catch (err) {
      var message = String(err && err.message || err);
      var deferred = /quota|limit|too many/i.test(message);
      if (deferred) quota = 0;
      results.push({ ok: false, deferred: deferred, error: message });
    }
  }
  return { ok: true, results: results, quota: MailApp.getRemainingDailyQuota() };
}
