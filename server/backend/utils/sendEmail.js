const nodemailer = require('nodemailer');
const fetch = require('node-fetch');

/**
 * Sends transactional security emails (e.g. Password Recovery OTP).
 * Delivery Priority:
 *  1. Brevo HTTPS API (BREVO_API_KEY) — recommended on Render (no SMTP port blocking)
 *  2. Standard SMTP (SMTP_HOST + SMTP_USER + SMTP_PASS, e.g. Gmail App Password)
 *  3. Dynamic Ethereal test account / console fallback for local dev
 */
const sendEmail = async (options) => {
  const isPlaceholder = (addr) => !addr || addr.trim().toLowerCase() === 'noreply@petlink.com';
  const rawBrevoSender = (process.env.BREVO_SENDER_EMAIL || '').trim();
  const rawSmtpUser = (process.env.SMTP_USER || '').trim();
  const rawSmtpFrom = (process.env.SMTP_FROM || '').trim();

  const senderEmail =
    (!isPlaceholder(rawBrevoSender) && rawBrevoSender) ||
    (!isPlaceholder(rawSmtpUser) && rawSmtpUser) ||
    (!isPlaceholder(rawSmtpFrom) && rawSmtpFrom) ||
    'noreply@petlink.com';
  const senderName = (process.env.BREVO_SENDER_NAME || 'PetLink Security').trim();

  // 1. Brevo HTTP Transactional API (300 free emails/day, HTTPS port 443)
  if (process.env.BREVO_API_KEY) {
    try {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        timeout: 15000,
        headers: {
          'accept': 'application/json',
          'content-type': 'application/json',
          'api-key': process.env.BREVO_API_KEY.trim(),
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: options.email }],
          subject: options.subject,
          htmlContent: options.html || `<p>${options.message}</p>`,
          textContent: options.message || '',
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        console.error(`Brevo API error (${response.status}): ${errBody}`);
        let parsedMsg = 'Email delivery failed via Brevo.';
        try {
          const parsed = JSON.parse(errBody);
          if (parsed?.message) {
            parsedMsg = `Brevo delivery error: ${parsed.message}`;
          }
        } catch {
          // keep default message
        }
        throw new Error(parsedMsg);
      }

      const data = await response.json();
      console.log(`Email dispatched via Brevo: ${data.messageId || 'ok'}`);
      return { provider: 'brevo', messageId: data.messageId || null };
    } catch (error) {
      console.error(`Brevo dispatch failure: ${error.message}`);
      // Do not silently hang on blocked SMTP ports when Brevo is explicitly configured
      throw new Error(error.message || 'Email could not be delivered.');
    }
  }

  let transporter;
  let provider = 'smtp';

  // 2. Standard SMTP (e.g. Gmail App Password)
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT, 10) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      connectionTimeout: 12000,
      greetingTimeout: 12000,
      socketTimeout: 15000,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS.replace(/\s+/g, ''),
      },
    });
  } else {
    // 3. Ethereal test SMTP / console fallback for local dev
    provider = 'ethereal';
    try {
      const testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
      console.log('Created dynamic Ethereal Mail testing account...');
    } catch (err) {
      console.log('\n==================================================');
      console.log('MOCK EMAIL LOG (NO BREVO OR SMTP CREDENTIALS IN .ENV)');
      console.log(`To:      ${options.email}`);
      console.log(`Subject: ${options.subject}`);
      console.log('--------------------------------------------------');
      console.log(options.message || options.html);
      console.log('==================================================\n');
      return { provider: 'console', previewUrl: null };
    }
  }

  try {
    const mailOptions = {
      from: `"${senderName}" <${senderEmail}>`,
      to: options.email,
      subject: options.subject,
      text: options.message,
      html: options.html || `<p>${options.message}</p>`,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log(`Email dispatched (${provider}): ${info.messageId}`);

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`\nClick link to view password reset email preview:\n${previewUrl}\n`);
    }
    return { provider, messageId: info.messageId, previewUrl: previewUrl || null };
  } catch (error) {
    console.error(`Nodemailer delivery failure: ${error.message}`);
    throw new Error(`Email could not be delivered (${error.message}).`);
  }
};

module.exports = sendEmail;
