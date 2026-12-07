/**
 * Dream Payroll relay.
 * Deploy as a web app: execute as me, access anyone.
 *
 * Config, first match wins:
 *   1. Script Properties RELAY_SECRET, ROOT_FOLDER_ID, ALLOWED_RECIPIENTS
 *   2. The RELAY_CONFIG object in Config.gs (copy Config.example.gs; that file stays out of git)
 *
 * ALLOWED_RECIPIENTS is an optional comma-separated list. When it is set, mail
 * to any other address is rejected.
 *
 * Mail is sent with the Gmail advanced service (Gmail.Users.Messages.send) so
 * a consumer account uses its Gmail sending limit (about 500 a day) instead of
 * the MailApp Apps Script quota (about 100 a day). Set RELAY_MAILER to mailapp
 * to fall back to MailApp. When a send hits a quota or rate error the item
 * comes back deferred so the Worker can resume the next day.
 *
 * Run authorizeRelay once from the editor. After gmail.send is added to the
 * manifest, run it again and accept the new consent screen.
 */

function doPost(e) {
  try {
    var body = JSON.parse((e.postData && e.postData.contents) || '{}');
    var cfg = relayConfig_();
    if (!constantTimeEqual_(body.secret, cfg.secret)) {
      return json_({ ok: false, error: 'unauthorized' });
    }
    if (body.action === 'ping') return json_({ ok: true, quota: MailApp.getRemainingDailyQuota() });
    if (body.action === 'ensureFolder') return json_(ensureFolder_(body.folderPath, cfg.root));
    if (body.action === 'upload') return json_(upload_(body.items || [], cfg.root));
    if (body.action === 'email') return json_(email_(body.items || [], cfg.allowed));
    if (body.action === 'sendFromDrive') return json_(sendFromDrive_(body.items || [], cfg.allowed));
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

/**
 * First-time consent, and the one-time re-consent after gmail.send is added.
 * Touches Drive and Mail so Apps Script shows the Allow screen. Does not call
 * Gmail.Users.getProfile (that would ask for gmail.readonly as well).
 */
function authorizeRelay() {
  var cfg = relayConfig_();
  DriveApp.getRootFolder();
  if (cfg.root) DriveApp.getFolderById(cfg.root);
  var quota = MailApp.getRemainingDailyQuota();
  Logger.log('Relay authorized. MailApp remaining daily quota: ' + quota + '. Mailer: ' + (cfg.mailer || 'gmail'));
  return 'Authorized. MailApp remaining daily quota: ' + quota + '. Re-run this after adding the Gmail scope.';
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function relayConfig_() {
  var props = PropertiesService.getScriptProperties();
  function pick(key) {
    var fromProps = props.getProperty(key);
    if (fromProps) return fromProps;
    if (typeof RELAY_CONFIG !== 'undefined' && RELAY_CONFIG && RELAY_CONFIG[key]) return String(RELAY_CONFIG[key]);
    return '';
  }
  return {
    secret: pick('RELAY_SECRET'),
    root: pick('ROOT_FOLDER_ID'),
    allowed: pick('ALLOWED_RECIPIENTS'),
    mailer: (pick('RELAY_MAILER') || 'gmail').toLowerCase()
  };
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

/** Find or create each path segment. Caller must already hold the script lock. */
function folderByPath_(root, path) {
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

function withFolderLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

/** One folder for the month, created once. The lock stops parallel shards making duplicates. */
function ensureFolder_(path, rootId) {
  if (!rootId) return { ok: false, error: 'ROOT_FOLDER_ID is not set' };
  if (!path) return { ok: false, error: 'folderPath is required' };
  var folderId = withFolderLock_(function () {
    var root = DriveApp.getFolderById(rootId);
    return folderByPath_(root, path).getId();
  });
  return { ok: true, folderId: folderId, folderPath: path };
}

function upload_(items, rootId) {
  if (!rootId) return { ok: false, error: 'ROOT_FOLDER_ID is not set' };
  var folderIds = {};
  var needsPath = false;
  for (var n = 0; n < items.length; n++) {
    var probe = items[n] || {};
    if (!probe.folderId && probe.folderPath) needsPath = true;
  }
  if (needsPath) {
    withFolderLock_(function () {
      var root = DriveApp.getFolderById(rootId);
      for (var p = 0; p < items.length; p++) {
        var pending = items[p] || {};
        if (pending.folderId || !pending.folderPath || folderIds[pending.folderPath]) continue;
        folderIds[pending.folderPath] = folderByPath_(root, pending.folderPath).getId();
      }
    });
  }
  var results = [];
  for (var i = 0; i < items.length; i++) {
    try {
      var item = items[i] || {};
      if (!item.name || !item.base64) {
        results.push({ name: item.name || '', error: 'name and base64 are required' });
        continue;
      }
      var folderId = item.folderId || folderIds[item.folderPath] || '';
      if (!folderId) {
        results.push({ name: item.name, error: 'folder is missing' });
        continue;
      }
      var folder = DriveApp.getFolderById(folderId);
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

function recipientAllowed_(to, list) {
  var raw = String(list || '').trim();
  if (!raw) return true;
  var allowed = raw.split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
  if (!allowed.length) return true;
  var addr = String(to || '').trim().toLowerCase();
  var wrapped = addr.match(/<([^>]+)>/);
  if (wrapped) addr = wrapped[1].trim();
  return allowed.indexOf(addr) !== -1;
}

function email_(items, allowedList) {
  var quota = MailApp.getRemainingDailyQuota();
  var results = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    if (!recipientAllowed_(item.to, allowedList)) {
      results.push({ ok: false, error: 'recipient not allowed' });
      continue;
    }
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

function quotaMessage_(message) {
  return /quota|rate|limit|too many|user-rate|429|daily/i.test(String(message || ''));
}

function headerSafe_(value) {
  return String(value || '').replace(/[\r\n]/g, ' ').slice(0, 240);
}

/** MIME send through the Gmail advanced service. Counts against the account's Gmail limit. */
function sendGmail_(to, subject, html, blob) {
  var boundary = 'dp_' + Utilities.getUuid();
  var name = headerSafe_(blob.getName() || 'payslip.pdf');
  var mime = [
    'To: ' + headerSafe_(to),
    'Subject: ' + headerSafe_(subject),
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="' + boundary + '"',
    '',
    '--' + boundary,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: 7bit',
    '',
    String(html || ''),
    '',
    '--' + boundary,
    'Content-Type: application/pdf; name="' + name + '"',
    'Content-Disposition: attachment; filename="' + name + '"',
    'Content-Transfer-Encoding: base64',
    '',
    Utilities.base64Encode(blob.getBytes()),
    '',
    '--' + boundary + '--'
  ].join('\r\n');
  var raw = Utilities.base64EncodeWebSafe(mime).replace(/=+$/, '');
  Gmail.Users.Messages.send({ raw: raw }, 'me');
}

function sendFromDrive_(items, allowedList) {
  var cfg = relayConfig_();
  if (cfg.mailer === 'mailapp') return email_(items, allowedList);
  var results = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    if (!recipientAllowed_(item.to, allowedList)) {
      results.push({ ok: false, error: 'recipient not allowed' });
      continue;
    }
    try {
      if (!item.to) throw new Error('missing recipient');
      if (!item.driveFileId) throw new Error('driveFileId is required');
      var file = DriveApp.getFileById(item.driveFileId);
      var blob = file.getBlob();
      blob.setName(item.filename || file.getName() || 'payslip.pdf');
      sendGmail_(item.to, item.subject || 'Salary slip', item.html || '<p>Salary slip attached.</p>', blob);
      results.push({ ok: true, mailer: 'gmail' });
    } catch (err) {
      var message = String(err && err.message || err);
      results.push({ ok: false, deferred: quotaMessage_(message), error: message });
    }
  }
  return { ok: true, results: results, mailer: 'gmail' };
}
