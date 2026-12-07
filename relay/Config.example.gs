/**
 * Copy this file to Config.gs (gitignored) when clasp cannot set Script Properties.
 * Script Properties win when both are set.
 *
 * ALLOWED_RECIPIENTS is optional. Leave it blank to allow any recipient.
 * When it is set, the relay refuses mail to any other address.
 * RELAY_MAILER is gmail (Gmail advanced service, about 500 a day) or mailapp.
 */
var RELAY_CONFIG = {
  RELAY_SECRET: 'change-me',
  ROOT_FOLDER_ID: 'your-drive-folder-id',
  ALLOWED_RECIPIENTS: 'office.corporatecentral@gmail.com',
  RELAY_MAILER: 'gmail'
};
