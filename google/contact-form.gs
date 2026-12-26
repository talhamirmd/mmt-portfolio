/**
 * The other half of the contact form: it gets what a visitor typed in and sends me an email about it.
 *
 * This does not run on the site. It runs at script.google.com in a Google account of mine, see "Contact form" in
 * README.md. Everybody can call it, so it trusts nothing: only an email address or a phone number gets into the email.
 */

/** Gets the emails. Not the account that the script runs in, because Gmail may stay silent about emails from myself. */
const TO = 'talhamirmohd@gmail.com';

/** More emails than this in one day are not visitors, so the script stops until tomorrow. */
const PER_DAY = 40;

/** Opening the address of the script in a browser shows {"ok":true}. So it is easy to see that everybody can reach it. */
function doGet() {
  return answer(true);
}

function doPost({ parameter }) {
  // People never see this field, so whoever fills it in is a robot. It hears that all went well and does not try again.
  if (parameter._gotcha) return answer(true);

  const email = write(parameter);
  if (!email || !oneMoreToday()) return answer(false);
  MailApp.sendEmail({ to: TO, name: 'Portfolio', ...email });
  return answer(true);
}

/** Writes the email. Gives nothing back when the visitor's data is neither an email address nor a phone number. */
function write({ email = '', whatsapp = '' }) {
  if (email.length <= 254 && /^[\w.!#$%&'*+=?^`{|}~-]+@[a-z\d-]+(\.[a-z\d-]+)+$/i.test(email)) {
    return {
      subject: `Please contact ${email}`,
      body: `${email} left this address on your portfolio.\n\nTo answer, just reply to this email.`,
      replyTo: email,
    };
  }
  if (/^\+[1-9]\d{7,14}$/.test(whatsapp)) {
    return {
      subject: `Please contact ${whatsapp}`,
      body: `${whatsapp} left this WhatsApp number on your portfolio.\n\nOpen the chat: https://wa.me/${whatsapp.slice(1)}`,
    };
  }
  return null;
}

/** Counts the emails of the day. Says no after too many, so nobody can flood my mailbox. */
function oneMoreToday() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const store = PropertiesService.getScriptProperties();
    const today = new Date().toISOString().slice(0, 10);
    const [day, count] = (store.getProperty('sent') || '').split(' ');
    const sent = day === today ? Number(count) : 0;
    if (sent >= PER_DAY) return false;
    store.setProperty('sent', `${today} ${sent + 1}`);
    return true;
  } finally {
    lock.releaseLock();
  }
}

function answer(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok })).setMimeType(ContentService.MimeType.JSON);
}
