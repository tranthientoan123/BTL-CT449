const nodemailer = require("nodemailer");

let transporter = null;

function getTransporter() {
    if (!process.env.SMTP_HOST) return null;
    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT) || 587,
            secure: process.env.SMTP_SECURE === "true",
            auth: process.env.SMTP_USER
                ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
                : undefined
        });
    }
    return transporter;
}

const outbox = [];

async function sendMail({ to, subject, text }) {
    const smtp = getTransporter();
    if (!smtp) {
        outbox.push({ to, subject, text, sentAt: new Date() });
        if (outbox.length > 50) outbox.shift();
        if (process.env.NODE_ENV !== "test") {
            console.log(`[Email chưa cấu hình SMTP] Tới: ${to}\nTiêu đề: ${subject}\n${text}\n`);
        }
        return { delivered: false };
    }
    await smtp.sendMail({
        from: process.env.MAIL_FROM || process.env.SMTP_USER,
        to,
        subject,
        text
    });
    return { delivered: true };
}

module.exports = { sendMail, outbox };
