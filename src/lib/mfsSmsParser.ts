export type MfsProvider = "bkash" | "nagad";

export interface ParsedMfsSms {
  provider: MfsProvider;
  senderMobile: string;
  trxId: string;
  amount: number;
}

export function normalizeBdMobile(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("8801") && digits.length === 13) {
    return digits.slice(2);
  }
  if (digits.startsWith("01") && digits.length === 11) {
    return digits;
  }
  return digits;
}

export function detectAuthenticProvider(senderId: string, body?: string): MfsProvider | null {
  const cleaned = senderId.trim().toLowerCase().replace(/[^a-z0-9]/g, "");

  // Strictly reject personal 11-digit BD mobile numbers to block spoofed SMS
  if (/^(88)?01\d{9}$/.test(cleaned)) {
    return null;
  }

  if (cleaned === "bkash" || cleaned === "16247" || cleaned.includes("bkash")) {
    return "bkash";
  }

  if (cleaned === "nagad" || cleaned === "16167" || cleaned.includes("nagad")) {
    return "nagad";
  }

  // Only allow explicit test sender if caller is in test mode (handled separately)
  void body;
  return null;
}

export function parseMfsReceivedSms(senderId: string, rawBody: string, allowTestSender = false): ParsedMfsSms | null {
  const body = rawBody.replace(/\r\n/g, "\n").trim();
  if (!body) return null;

  let provider = detectAuthenticProvider(senderId, body);
  if (!provider && allowTestSender) {
    const lowerSender = senderId.toLowerCase();
    if (lowerSender.includes("bkash")) provider = "bkash";
    else if (lowerSender.includes("nagad")) provider = "nagad";
  }
  if (!provider) return null;

  // Must be an incoming credit/received message (never outgoing Send Money / Cash Out)
  const isIncoming =
    /you have received/i.test(body) ||
    /money received/i.test(body) ||
    /cash in\s+tk/i.test(body) ||
    /received payment/i.test(body);

  if (!isIncoming) return null;

  // Extract amount: "Tk 499.00", "Amount: Tk 1,499.00", "Tk. 449"
  const amountMatch =
    body.match(/(?:received(?:\s+payment)?|amount\s*:?|cash in)\s*tk\.?\s*([\d,]+(?:\.\d{1,2})?)/i) ||
    body.match(/tk\.?\s*([\d,]+(?:\.\d{1,2})?)/i);

  if (!amountMatch) return null;
  const amount = Number(amountMatch[1].replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) return null;

  // Extract sender mobile: "from 017XXXXXXXX" or "Sender: 017XXXXXXXX"
  const mobileMatch =
    body.match(/(?:from|sender\s*:?)\s*(\+?88)?(01[3-9]\d{8})/i) ||
    body.match(/\b(\+?88)?(01[3-9]\d{8})\b/);

  if (!mobileMatch) return null;
  const senderMobile = normalizeBdMobile(mobileMatch[2] || mobileMatch[0]);
  if (!/^01[3-9]\d{8}$/.test(senderMobile)) return null;

  // Extract TrxID / TxnID
  const trxMatch = body.match(/(?:trx\s*id|txn\s*id|txnid|trxid)\s*:?\s*([A-Z0-9]{6,20})/i);
  if (!trxMatch) return null;
  const trxId = trxMatch[1].trim().toUpperCase();

  return {
    provider,
    senderMobile,
    trxId,
    amount,
  };
}
