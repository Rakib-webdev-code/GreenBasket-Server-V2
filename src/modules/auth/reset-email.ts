import { env } from "../../config/env.js";

export const sendPasswordResetEmail = async (to: string, resetUrl: string): Promise<void> => {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [to],
      subject: "Reset your GreenBasket password",
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h2>Reset your GreenBasket password</h2><p>We received a request to reset your password. This link expires in 30 minutes.</p><p><a href="${resetUrl}" style="display:inline-block;padding:12px 20px;background:#24583d;color:#fff;text-decoration:none;border-radius:8px">Reset password</a></p><p>If you did not request this, you can ignore this email.</p></div>`
    }),
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    throw new Error("Password reset email could not be sent");
  }
};
