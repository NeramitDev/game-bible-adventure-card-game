import type { Locale } from "@/domain/shared/types";

const ERROR_MESSAGES: Record<string, { th: string; en: string }> = {
  INVALID_CREDENTIALS: {
    th: "รหัสโบสถ์ ชื่อผู้ใช้ หรือรหัสผ่านไม่ถูกต้อง",
    en: "Invalid church code, display name, or PIN",
  },
  ACCOUNT_LOCKED: {
    th: "บัญชีถูกล็อกชั่วคราว 15 นาทีเนื่องจากใส่ PIN ผิดหลายครั้ง",
    en: "Account temporarily locked for 15 minutes due to repeated failed attempts",
  },
  IP_LOCKED: {
    th: "พยายามเข้าสู่ระบบผิดหลายครั้ง กรุณารอสักครู่แล้วลองใหม่",
    en: "Too many failed attempts from this network. Please try again later",
  },
  JOIN_RATE_LIMITED: {
    th: "สมัครสมาชิกบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่",
    en: "Too many registration attempts. Please try again later",
  },
  DISPLAY_NAME_TAKEN: {
    th: "ชื่อนี้มีผู้ใช้งานในโบสถ์แล้ว กรุณาใช้ชื่ออื่น",
    en: "This display name is already taken in this church",
  },
  CHURCH_NOT_FOUND: {
    th: "ไม่พบรหัสเชิญคริสตจักรนี้",
    en: "Church invite code not found",
  },
  PDPA_CONSENT_REQUIRED: {
    th: "กรุณายืนยันความยินยอมจากผู้ปกครอง (สำหรับผู้มีอายุต่ำกว่า 20 ปี)",
    en: "Parental or guardian PDPA consent is required for users under 20",
  },
  INVALID_PIN_FORMAT: {
    th: "PIN ต้องเป็นตัวเลข 6 หลัก",
    en: "Youth PIN must be exactly 6 digits",
  },
  WORSHIP_LOCK_ACTIVE: {
    th: "กำลังอยู่ในช่วงนมัสการ — เกมและกิจกรรมพักชั่วคราว",
    en: "Worship in progress — gameplay is paused until service ends",
  },
  SANCTUARY_CLOSED: {
    th: "เปิดให้ใช้งานเฉพาะช่วงเวลาเปิดโบสถ์ (SANCTUARY_OPEN) เท่านั้น",
    en: "Only available during SANCTUARY_OPEN hours",
  },
  NO_LAMP_OIL: {
    th: "น้ำมันตะเกียงวันนี้หมดแล้ว — ชวนเพื่อนเล่นโหมดซ้อมได้ฟรี!",
    en: "Out of daily Lamp Oil — try Friendly Sparring for free!",
  },
  WAITING_FOR_OPPONENT: {
    th: "กรุณารอเพื่อนเข้าร่วมห้องก่อนเริ่มเล่น",
    en: "Waiting for a friend to join this room before playing",
  },
  ROOM_NOT_FOUND: {
    th: "ไม่พบห้องนี้ กรุณาตรวจสอบรหัสห้องอีกครั้ง",
    en: "Active room not found. Check the room code and try again",
  },
  ROOM_FULL_OR_ALREADY_JOINED: {
    th: "ห้องนี้เต็มแล้วหรือคุณเข้าร่วมอยู่แล้ว",
    en: "Battle room is already full or you already joined",
  },
  CHECKIN_RATE_LIMITED: {
    th: "กรอก PIN เช็คอินผิดหลายครั้ง กรุณารอ 5 นาทีแล้วลองใหม่",
    en: "Too many failed check-in attempts. Please wait 5 minutes",
  },
  INVALID_CHECKIN_PIN: {
    th: "PIN เช็คอินไม่ถูกต้องหรือหมดอายุแล้ว (เปลี่ยนทุก 5 นาที)",
    en: "Invalid or expired church check-in PIN (rotates every 5 minutes)",
  },
  ALREADY_CHECKED_IN: {
    th: "วันนี้คุณเช็คอินที่โบสถ์เรียบร้อยแล้ว",
    en: "You have already checked in today",
  },
  CHECKIN_REQUIRED: {
    th: "กรุณาเช็คอินที่โบสถ์ในขั้นตอนที่ 1 ก่อนรับคำอวยพรผู้ใหญ่",
    en: "Please complete Sanctuary Check-in first before scanning an Elder Blessing",
  },
  ELDER_SCAN_RATE_LIMITED: {
    th: "กรอกรหัสคำอวยพรผู้ใหญ่ผิดหลายครั้ง กรุณารอ 15 นาที",
    en: "Too many invalid elder scan attempts. Please wait 15 minutes",
  },
  INVALID_ELDER_TOKEN: {
    th: "รหัสสำรอง 4 ตัวหรือ QR การ์ดผู้ใหญ่ไม่ถูกต้อง/หมดอายุ",
    en: "Invalid or expired Elder QR token or 4-char backup code",
  },
  ELDER_NOT_FOUND: {
    th: "ไม่พบการ์ดผู้ใหญ่ที่เปิดใช้งานในคริสตจักรนี้",
    en: "Active elder card not found in this church",
  },
  ALREADY_SCANNED_ELDER: {
    th: "สัปดาห์นี้คุณรับคำอวยพรจากผู้ใหญ่ท่านนี้ไปแล้ว",
    en: "You already received a blessing from this elder this week",
  },
  WEEKLY_ELDER_CAP_REACHED: {
    th: "สัปดาห์นี้คุณรับคำอวยพรครบ 3 ท่านแล้ว",
    en: "You have reached the weekly cap of 3 elder blessings",
  },
  ALREADY_SUBMITTED_ROUND: {
    th: "คุณส่งคำตอบของรอบนี้ไปแล้ว",
    en: "You already submitted your answer for this round",
  },
  ALREADY_COMPLETED_TODAY: {
    th: "วันนี้คุณทำ Daily Cipher สำเร็จแล้ว",
    en: "You already completed today's Daily Cipher",
  },
  ELDER_TOKEN_INVALID: {
    th: "ไม่พบลิงก์ผู้ใหญ่ หรือลิงก์หมดอายุแล้ว กรุณาขอลิงก์ใหม่จากพี่เลี้ยง",
    en: "Elder link not found or expired. Please request a new link from your youth leader",
  },
  ELDER_RATE_LIMITED: {
    th: "ส่งข้อมูลบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่",
    en: "Too many submissions. Please wait a moment and try again",
  },
  TOO_MANY_QUESTIONS: {
    th: "นำเข้าได้สูงสุด 200 ข้อต่อครั้ง",
    en: "Cannot import more than 200 questions per request",
  },
  SSE_CONNECTION_LIMIT: {
    th: "เปิดการเชื่อมต่อพร้อมกันมากเกินไป กรุณาปิดแท็บที่ไม่ได้ใช้",
    en: "Too many active realtime tabs open. Please close unused tabs",
  },
  CSRF_FORBIDDEN: {
    th: "คำขอไม่ผ่านการตรวจสอบความปลอดภัย กรุณารีเฟรชหน้าเว็บ",
    en: "Security origin check failed. Please refresh the page",
  },
};

export function mapApiError(
  code: string | undefined,
  locale: Locale,
  fallbackTh: string,
  fallbackEn: string,
): string {
  if (code && ERROR_MESSAGES[code]) {
    return ERROR_MESSAGES[code]![locale];
  }
  return locale === "en" ? fallbackEn : fallbackTh;
}
