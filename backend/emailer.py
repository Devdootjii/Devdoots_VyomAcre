"""
emailer.py
Minimal SMTP sender for the password-reset link. Standard library only —
no extra dependency to install on Render.

If SMTP is not configured (SMTP_USER / SMTP_PASSWORD empty), `send_email`
returns False and logs why. Nothing raises: a missing mail server must not
turn "forgot password" into a 500.
"""

import logging
import smtplib
from email.message import EmailMessage

from config import settings

logger = logging.getLogger("vyomacre.email")


def is_configured() -> bool:
    """True when there is enough config to actually send mail."""
    return bool(settings.SMTP_USER and settings.SMTP_PASSWORD and settings.SMTP_HOST)


def send_email(to: str, subject: str, text_body: str, html_body: str | None = None) -> bool:
    """
    Sends one plain-text (optionally multipart) email.

    Returns True when the server accepted it, False otherwise. Never raises.
    """
    if not is_configured():
        logger.warning("SMTP not configured — skipped email to %s", to)
        return False

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_USER}>"
    msg["To"] = to
    msg.set_content(text_body)
    if html_body:
        msg.add_alternative(html_body, subtype="html")

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as smtp:
            smtp.ehlo()
            smtp.starttls()
            smtp.ehlo()
            smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            smtp.send_message(msg)
        logger.info("sent '%s' to %s", subject, to)
        return True
    except Exception:
        # Wrong app password, blocked port, provider rate limit — all end here.
        logger.exception("could not send '%s' to %s", subject, to)
        return False


def send_password_reset(to: str, name: str, reset_link: str, minutes: int) -> bool:
    """The one email the app sends today."""
    subject = "Reset your VyomAcre password"
    text = (
        f"Hi {name or 'there'},\n\n"
        f"Someone asked to reset the password for this VyomAcre account.\n\n"
        f"Open this link to set a new one (valid for {minutes} minutes):\n"
        f"{reset_link}\n\n"
        f"If this wasn't you, ignore this email — your password stays as it is.\n\n"
        f"— VyomAcre"
    )
    html = f"""
    <div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#050A08;padding:28px">
      <div style="max-width:520px;margin:0 auto;background:#0A1410;border:1px solid #1C2A22;border-radius:16px;padding:28px;color:#F4F8F5">
        <p style="margin:0 0 6px;font-size:18px;font-weight:700"><span style="color:#E8894E">Vyom</span><span style="color:#00E585">Acre</span></p>
        <p style="margin:0 0 22px;font-size:11px;letter-spacing:.18em;color:#5E6B62">ROOFTOP LEASING</p>
        <p style="margin:0 0 12px;font-size:15px;line-height:1.6">Hi {name or 'there'},</p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.7;color:#A9B6AE">
          Someone asked to reset the password for this account. The link below works once and
          expires in {minutes} minutes.
        </p>
        <p style="margin:0 0 22px">
          <a href="{reset_link}" style="display:inline-block;background:#00E585;color:#04160C;font-weight:700;text-decoration:none;padding:13px 22px;border-radius:10px;font-size:14px">
            Set a new password
          </a>
        </p>
        <p style="margin:0;font-size:12px;line-height:1.6;color:#5E6B62">
          If this wasn't you, ignore this email — your password stays as it is.
        </p>
      </div>
    </div>
    """
    return send_email(to, subject, text, html)
