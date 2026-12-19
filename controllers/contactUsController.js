const nodemailer = require("nodemailer");

exports.handleContactForm = async (req, res) => {
  const { MAIL_USER, MAIL_PASSWORD, CONTACT_TO } = process.env;
  if (!MAIL_USER || !MAIL_PASSWORD || !CONTACT_TO) {
    return res.status(503).json({ message: "Email is unavailable. No message was sent." });
  }
  const { name, email, message, phone = "" } = req.body || {};
  if (
    ![name, email, message, phone].every((v) => typeof v === "string") ||
    !name.trim() ||
    name.length > 120 ||
    !message.trim() ||
    message.length > 3000 ||
    phone.length > 40 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return res.status(400).json({ message: "Please check your contact details and message." });
  }
  try {
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
      auth: { user: MAIL_USER, pass: MAIL_PASSWORD },
      connectionTimeout: 10000,
      socketTimeout: 15000,
    });
    await transport.sendMail({
      from: MAIL_USER,
      to: CONTACT_TO,
      subject: "MindWell Hub contact request",
      text: [name, email, phone, message].join("\n"),
    });
    res.json({ message: "Your message was sent." });
  } catch {
    res.status(502).json({ message: "Delivery failed. Please try again later." });
  }
};
