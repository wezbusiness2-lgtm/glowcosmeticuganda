// server/apiApp.ts
import crypto2 from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// src/data/glowPlans.ts
var GLOW_FUNDING_RULES = {
  welcomeBonus: 2e3,
  dailyCheckInBonus: 200,
  minDeposit: 15e3,
  minWithdrawal: 3e3,
  withdrawalFeePercent: 15,
  withdrawalWindow: "9am - 9pm",
  referralRates: [
    { level: "Level 1 (Direct)", percent: 20 },
    { level: "Level 2", percent: 2 },
    { level: "Level 3", percent: 1 }
  ]
};
var GLOW_PRODUCT_PLANS = [
  {
    id: "glow-radiance-bar-soap",
    rank: 1,
    productName: "GLOW Radiance Bar Soap",
    productCategory: "Daily Care",
    productDescription: "Botanical clarifying bar infused with warm citrus extracts for bright, clean skin.",
    productForm: "soap",
    image: "/src/assets/images/glow_radiance_soap_1797237757205.jpg",
    group: "Daily Care",
    investAmount: 15e3,
    cycleDays: 60,
    dailyIncome: 3e3,
    totalIncome: 18e4
  },
  {
    id: "glow-vitamin-c-serum",
    rank: 2,
    productName: "GLOW Vitamin C Serum",
    productCategory: "Daily Care",
    productDescription: "Concentrated radiance facial drops targeting uneven tone and daily antioxidant defense.",
    productForm: "serum",
    image: "/src/assets/images/glow_vitamin_c_serum_1797237758880.jpg",
    group: "Daily Care",
    investAmount: 3e4,
    cycleDays: 60,
    dailyIncome: 6e3,
    totalIncome: 36e4
  },
  {
    id: "glow-carrot-lotion",
    rank: 3,
    productName: "GLOW Carrot Lotion",
    productCategory: "Daily Care",
    productDescription: "Signature carrot extract brightening lotion engineered for smooth, luminous hydration.",
    productForm: "lotion",
    image: "/src/assets/images/glow_carrot_lotion_1797237757663.jpg",
    group: "Daily Care",
    investAmount: 5e4,
    cycleDays: 60,
    dailyIncome: 1e4,
    totalIncome: 6e5
  },
  {
    id: "glow-shea-body-butter",
    rank: 4,
    productName: "GLOW Shea Body Butter",
    productCategory: "Daily Care",
    productDescription: "Whipped Ugandan shea butter balm providing deep moisture lock and velvet softness.",
    productForm: "butter",
    image: "/src/assets/images/glow_shea_butter_1797237757664.jpg",
    group: "Daily Care",
    investAmount: 7e4,
    cycleDays: 60,
    dailyIncome: 14e3,
    totalIncome: 84e4
  },
  {
    id: "glow-brightening-body-milk",
    rank: 5,
    productName: "GLOW Brightening Body Milk",
    productCategory: "Targeted Care",
    productDescription: "Silky niacinamide and botanical body milk supporting even tone across all skin types.",
    productForm: "milk",
    image: "/src/assets/images/glow_body_milk_1797237758076.jpg",
    group: "Targeted Care",
    investAmount: 1e5,
    cycleDays: 60,
    dailyIncome: 2e4,
    totalIncome: 12e5
  },
  {
    id: "glow-exfoliating-scrub-set",
    rank: 6,
    productName: "GLOW Exfoliating Scrub Set",
    productCategory: "Targeted Care",
    productDescription: "Dual-jar botanical polish and soothing mist kit for weekly micro-exfoliation.",
    productForm: "scrub",
    image: "/src/assets/images/glow_exfoliating_scrub_1797240585519.jpg",
    group: "Targeted Care",
    investAmount: 15e4,
    cycleDays: 60,
    dailyIncome: 3e4,
    totalIncome: 18e5
  },
  {
    id: "glow-anti-aging-night-cream",
    rank: 7,
    productName: "GLOW Anti-Aging Night Cream",
    productCategory: "Targeted Care",
    productDescription: "Peptide and hyaluronic restorative cream working overnight for firm, supple radiance.",
    productForm: "cream",
    image: "/src/assets/images/glow_anti_aging_cream_1797237759643.jpg",
    group: "Targeted Care",
    investAmount: 2e5,
    cycleDays: 60,
    dailyIncome: 4e4,
    totalIncome: 24e5
  },
  {
    id: "glow-advanced-facial-kit",
    rank: 8,
    productName: "GLOW Advanced Facial Kit",
    productCategory: "Targeted Care",
    productDescription: "Complete 4-step clinical facial regimen combining cleanser, serum, cream, and SPF veil.",
    productForm: "kit",
    image: "/src/assets/images/glow_facial_kit_1797240584047.jpg",
    group: "Targeted Care",
    investAmount: 3e5,
    cycleDays: 60,
    dailyIncome: 6e4,
    totalIncome: 36e5
  },
  {
    id: "glow-royal-elixir-gold-set",
    rank: 9,
    productName: "GLOW Royal Elixir Gold Set",
    productCategory: "Targeted Care",
    productDescription: "24k gold-infused rejuvenating serum and peptide cream duo crafted for deep cellular renewal.",
    productForm: "kit",
    image: "/src/assets/images/glow_royal_elixir_1797240539327.jpg",
    group: "Targeted Care",
    investAmount: 5e5,
    cycleDays: 60,
    dailyIncome: 1e5,
    totalIncome: 6e6
  },
  {
    id: "glow-luxury-body-care-hamper",
    rank: 10,
    productName: "GLOW Luxury Body Care Hamper",
    productCategory: "Luxury Sets",
    productDescription: "Signature curated gift hamper featuring Carrot Lotion, Body Milk, Shea Butter, and Soap.",
    productForm: "hamper",
    image: "/src/assets/images/glow_body_hamper_1797240585562.jpg",
    group: "Luxury Sets",
    investAmount: 1e6,
    cycleDays: 60,
    dailyIncome: 2e5,
    totalIncome: 12e6
  },
  {
    id: "glow-premium-spa-collection",
    rank: 11,
    productName: "GLOW Premium Spa Collection",
    productCategory: "Luxury Sets",
    productDescription: "Flagship full-line salon & spa vault curated for executive retail and distributor partners.",
    productForm: "spa",
    image: "/src/assets/images/glow_spa_collection_1797240595631.jpg",
    group: "Luxury Sets",
    investAmount: 15e5,
    cycleDays: 60,
    dailyIncome: 3e5,
    totalIncome: 18e6
  },
  {
    id: "glow-executive-platinum-vault",
    rank: 12,
    productName: "GLOW Executive Platinum Vault",
    productCategory: "Luxury Sets",
    productDescription: "Flagship five-piece obsidian and gold presentation coffret for elite GLOW UGANDA partners.",
    productForm: "spa",
    image: "/src/assets/images/glow_executive_vault_1797240567229.jpg",
    group: "Luxury Sets",
    investAmount: 2e6,
    cycleDays: 60,
    dailyIncome: 4e5,
    totalIncome: 24e6
  }
];
var TEAM_BONUS_MILESTONES = [
  { id: "milestone-1", title: "Milestone 1", targetAmount: 3e5, rewardAmount: 1e4 },
  { id: "milestone-2", title: "Milestone 2", targetAmount: 1e6, rewardAmount: 35e3 },
  { id: "milestone-3", title: "Milestone 3", targetAmount: 3e6, rewardAmount: 12e4 },
  { id: "milestone-4", title: "Milestone 4", targetAmount: 5e6, rewardAmount: 25e4 },
  { id: "milestone-5", title: "Milestone 5", targetAmount: 1e7, rewardAmount: 6e5 },
  { id: "milestone-6", title: "Milestone 6", targetAmount: 2e7, rewardAmount: 15e5 }
];

// server/paymentGateway.ts
import crypto from "node:crypto";
function getFlwSecret() {
  const key = process.env.FLW_SECRET_KEY?.trim();
  return key && key.length >= 8 ? key : null;
}
function getFlwWebhookHash() {
  const hash = process.env.FLW_WEBHOOK_HASH?.trim();
  return hash && hash.length >= 4 ? hash : null;
}
function getCustomGatewayConfig() {
  return {
    collectUrl: process.env.PAYMENT_GATEWAY_COLLECT_URL?.trim() || null,
    verifyUrl: process.env.PAYMENT_GATEWAY_VERIFY_URL?.trim() || null,
    payoutUrl: process.env.PAYMENT_GATEWAY_PAYOUT_URL?.trim() || null,
    apiKey: process.env.PAYMENT_GATEWAY_API_KEY?.trim() || null,
    webhookSecret: process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET?.trim() || null
  };
}
function isAllowedGatewayHttpsUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1" || host === "169.254.169.254" || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }
  return true;
}
function toUganda256(phone) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("256")) return digits;
  if (digits.startsWith("0")) return `256${digits.slice(1)}`;
  return `256${digits}`;
}
async function initiateGatewayDeposit(params) {
  const flwKey = getFlwSecret();
  const intlPhone = toUganda256(params.phoneNumber);
  const network = params.tx.method.includes("Airtel") ? "AIRTEL" : "MTN";
  if (flwKey) {
    try {
      const res = await fetch("https://api.flutterwave.com/v3/charges?type=mobile_money_uganda", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${flwKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          tx_ref: params.tx.reference,
          amount: params.tx.amount,
          currency: "UGX",
          email: params.email || `${intlPhone}@glowuganda.local`,
          phone_number: intlPhone,
          fullname: params.fullName,
          network
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.status === "error") {
        return {
          configured: true,
          accepted: false,
          provider: "Flutterwave",
          message: data.message || "Payment gateway could not send mobile money prompt."
        };
      }
      return {
        configured: true,
        accepted: true,
        provider: "Flutterwave",
        gatewayTxId: data.data?.id !== void 0 ? String(data.data.id) : void 0,
        message: "Mobile money PIN prompt sent by Flutterwave payment gateway."
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: "Flutterwave",
        message: "Unable to reach Flutterwave payment gateway."
      };
    }
  }
  const custom = getCustomGatewayConfig();
  if (custom.collectUrl && custom.apiKey) {
    if (!isAllowedGatewayHttpsUrl(custom.collectUrl)) {
      return {
        configured: true,
        accepted: false,
        provider: "Payment Gateway",
        message: "Configured PAYMENT_GATEWAY_COLLECT_URL is not an allowed HTTPS endpoint."
      };
    }
    try {
      const res = await fetch(custom.collectUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${custom.apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          reference: params.tx.reference,
          amount: params.tx.amount,
          currency: "UGX",
          network: params.tx.method,
          phoneNumber: intlPhone,
          fullName: params.fullName
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          configured: true,
          accepted: false,
          provider: "Payment Gateway",
          message: data.error || data.message || "Payment gateway declined deposit initiation."
        };
      }
      const gwId = data.transactionId ?? data.id;
      return {
        configured: true,
        accepted: true,
        provider: "Payment Gateway",
        gatewayTxId: gwId !== void 0 ? String(gwId) : void 0,
        message: "Mobile money PIN prompt sent by payment gateway."
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: "Payment Gateway",
        message: "Unable to connect to payment gateway."
      };
    }
  }
  return {
    configured: false,
    accepted: true,
    provider: "Payment Gateway",
    message: "Awaiting payment gateway PIN confirmation."
  };
}
async function verifyGatewayDeposit(tx) {
  const flwKey = getFlwSecret();
  if (flwKey) {
    try {
      const endpoint = tx.gatewayTxId ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(tx.gatewayTxId)}/verify` : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(tx.reference)}`;
      const res = await fetch(endpoint, {
        method: "GET",
        headers: { Authorization: `Bearer ${flwKey}` }
      });
      const payload = await res.json().catch(() => ({}));
      const gwData = payload.data;
      const gwStatus = String(gwData?.status || "").toLowerCase();
      if (res.ok && payload.status === "success" && gwStatus === "successful" && gwData?.currency === "UGX" && Number(gwData?.amount) >= tx.amount) {
        return {
          configured: true,
          outcome: "confirmed",
          provider: "Flutterwave",
          gatewayTxId: gwData?.id !== void 0 ? String(gwData.id) : tx.gatewayTxId,
          message: "Payment gateway confirmed mobile money PIN payment."
        };
      }
      if (gwStatus === "failed" || gwStatus === "cancelled") {
        return {
          configured: true,
          outcome: "failed",
          provider: "Flutterwave",
          gatewayTxId: gwData?.id !== void 0 ? String(gwData.id) : tx.gatewayTxId,
          message: "Mobile money PIN confirmation failed or was cancelled."
        };
      }
      return {
        configured: true,
        outcome: "pending",
        provider: "Flutterwave",
        gatewayTxId: gwData?.id !== void 0 ? String(gwData.id) : tx.gatewayTxId,
        message: "Waiting for customer PIN confirmation on phone..."
      };
    } catch {
      return {
        configured: true,
        outcome: "pending",
        provider: "Flutterwave",
        message: "Could not reach Flutterwave to verify PIN confirmation yet."
      };
    }
  }
  const custom = getCustomGatewayConfig();
  if (custom.verifyUrl && custom.apiKey) {
    if (!isAllowedGatewayHttpsUrl(custom.verifyUrl)) {
      return {
        configured: true,
        outcome: "pending",
        provider: "Payment Gateway",
        message: "Configured PAYMENT_GATEWAY_VERIFY_URL is not a valid HTTPS URL."
      };
    }
    try {
      const verifyTarget = new URL(custom.verifyUrl);
      verifyTarget.searchParams.set("reference", tx.reference);
      if (tx.gatewayTxId) verifyTarget.searchParams.set("transactionId", tx.gatewayTxId);
      const res = await fetch(verifyTarget.toString(), {
        method: "GET",
        headers: { Authorization: `Bearer ${custom.apiKey}` }
      });
      const data = await res.json().catch(() => ({}));
      const s = String(data.status || "").toLowerCase();
      if (res.ok && (s === "successful" || s === "approved" || s === "completed") && (!data.currency || data.currency === "UGX") && (data.amount === void 0 || Number(data.amount) >= tx.amount)) {
        return {
          configured: true,
          outcome: "confirmed",
          provider: "Payment Gateway",
          gatewayTxId: data.id !== void 0 ? String(data.id) : tx.gatewayTxId,
          message: "Payment gateway confirmed deposit after PIN approval."
        };
      }
      if (s === "failed" || s === "cancelled" || s === "rejected") {
        return {
          configured: true,
          outcome: "failed",
          provider: "Payment Gateway",
          message: "Payment gateway declined or cancelled this deposit."
        };
      }
      return {
        configured: true,
        outcome: "pending",
        provider: "Payment Gateway",
        message: "Waiting for customer PIN confirmation on phone..."
      };
    } catch {
      return {
        configured: true,
        outcome: "pending",
        provider: "Payment Gateway",
        message: "Unable to reach payment gateway verify endpoint yet."
      };
    }
  }
  return {
    configured: false,
    outcome: "pending",
    provider: "Payment Gateway",
    message: "Deposit remains pending until confirmed by the payment gateway after PIN approval."
  };
}
async function initiateGatewayWithdraw(params) {
  const flwKey = getFlwSecret();
  const netAmount = params.tx.netAmount ?? Math.abs(params.tx.amount);
  if (flwKey) {
    if (params.bondedAccount.method === "Bank Account") {
      return {
        configured: true,
        accepted: false,
        provider: "Flutterwave",
        message: "Automated gateway payouts currently support MTN Mobile Money and Airtel Money accounts."
      };
    }
    try {
      const res = await fetch("https://api.flutterwave.com/v3/transfers", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${flwKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          account_bank: "MPS",
          account_number: toUganda256(params.bondedAccount.accountNumber),
          amount: netAmount,
          currency: "UGX",
          narration: `GLOW UGANDA Payout ${params.tx.reference}`,
          reference: params.tx.reference,
          beneficiary_name: params.bondedAccount.accountName,
          debit_currency: "UGX"
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.status === "error") {
        return {
          configured: true,
          accepted: false,
          provider: "Flutterwave",
          message: data.message || "Payment gateway declined withdrawal payout."
        };
      }
      return {
        configured: true,
        accepted: true,
        provider: "Flutterwave",
        gatewayTxId: data.data?.id !== void 0 ? String(data.data.id) : void 0,
        message: "Withdrawal queued with Flutterwave payment gateway for confirmation."
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: "Flutterwave",
        message: "Unable to reach Flutterwave payout gateway."
      };
    }
  }
  const custom = getCustomGatewayConfig();
  if (custom.payoutUrl && custom.apiKey) {
    if (!isAllowedGatewayHttpsUrl(custom.payoutUrl)) {
      return {
        configured: true,
        accepted: false,
        provider: "Payment Gateway",
        message: "Configured PAYMENT_GATEWAY_PAYOUT_URL is not a valid HTTPS URL."
      };
    }
    try {
      const res = await fetch(custom.payoutUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${custom.apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          reference: params.tx.reference,
          amount: netAmount,
          currency: "UGX",
          method: params.bondedAccount.method,
          accountNumber: params.bondedAccount.method === "Bank Account" ? params.bondedAccount.accountNumber : toUganda256(params.bondedAccount.accountNumber),
          accountName: params.bondedAccount.accountName
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          configured: true,
          accepted: false,
          provider: "Payment Gateway",
          message: data.error || data.message || "Payment gateway declined payout request."
        };
      }
      const gwId = data.transactionId ?? data.id;
      return {
        configured: true,
        accepted: true,
        provider: "Payment Gateway",
        gatewayTxId: gwId !== void 0 ? String(gwId) : void 0,
        message: "Withdrawal queued with payment gateway for confirmation."
      };
    } catch {
      return {
        configured: true,
        accepted: false,
        provider: "Payment Gateway",
        message: "Unable to connect to payout gateway."
      };
    }
  }
  return {
    configured: false,
    accepted: true,
    provider: "Payment Gateway",
    message: "Withdrawal submitted and awaiting payment gateway confirmation."
  };
}
async function verifyGatewayWithdraw(tx) {
  const flwKey = getFlwSecret();
  if (flwKey && tx.gatewayTxId) {
    try {
      const res = await fetch(
        `https://api.flutterwave.com/v3/transfers/${encodeURIComponent(tx.gatewayTxId)}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${flwKey}` }
        }
      );
      const payload = await res.json().catch(() => ({}));
      const gwStatus = String(payload.data?.status || "").toUpperCase();
      if (res.ok && payload.status === "success" && gwStatus === "SUCCESSFUL") {
        return {
          configured: true,
          outcome: "confirmed",
          provider: "Flutterwave",
          gatewayTxId: tx.gatewayTxId,
          message: "Payment gateway confirmed withdrawal payout completed."
        };
      }
      if (gwStatus === "FAILED") {
        return {
          configured: true,
          outcome: "failed",
          provider: "Flutterwave",
          gatewayTxId: tx.gatewayTxId,
          message: payload.data?.complete_message || "Payment gateway reported payout failed."
        };
      }
      return {
        configured: true,
        outcome: "pending",
        provider: "Flutterwave",
        gatewayTxId: tx.gatewayTxId,
        message: "Withdrawal is still processing with payment gateway..."
      };
    } catch {
      return {
        configured: true,
        outcome: "pending",
        provider: "Flutterwave",
        message: "Unable to reach Flutterwave to check payout status yet."
      };
    }
  }
  const custom = getCustomGatewayConfig();
  if (custom.verifyUrl && custom.apiKey) {
    if (!isAllowedGatewayHttpsUrl(custom.verifyUrl)) {
      return {
        configured: true,
        outcome: "pending",
        provider: "Payment Gateway",
        message: "Configured PAYMENT_GATEWAY_VERIFY_URL is not a valid HTTPS URL."
      };
    }
    try {
      const verifyTarget = new URL(custom.verifyUrl);
      verifyTarget.searchParams.set("reference", tx.reference);
      verifyTarget.searchParams.set("type", "withdrawal");
      if (tx.gatewayTxId) verifyTarget.searchParams.set("transactionId", tx.gatewayTxId);
      const res = await fetch(verifyTarget.toString(), {
        method: "GET",
        headers: { Authorization: `Bearer ${custom.apiKey}` }
      });
      const data = await res.json().catch(() => ({}));
      const s = String(data.status || "").toLowerCase();
      if (res.ok && (s === "successful" || s === "completed" || s === "approved")) {
        return {
          configured: true,
          outcome: "confirmed",
          provider: "Payment Gateway",
          gatewayTxId: tx.gatewayTxId,
          message: "Payment gateway confirmed withdrawal payout."
        };
      }
      if (s === "failed" || s === "reversed" || s === "rejected") {
        return {
          configured: true,
          outcome: "failed",
          provider: "Payment Gateway",
          gatewayTxId: tx.gatewayTxId,
          message: data.message || "Payment gateway reported payout failed."
        };
      }
      return {
        configured: true,
        outcome: "pending",
        provider: "Payment Gateway",
        message: "Withdrawal is still processing with payment gateway..."
      };
    } catch {
      return {
        configured: true,
        outcome: "pending",
        provider: "Payment Gateway",
        message: "Unable to check payout gateway status yet."
      };
    }
  }
  return {
    configured: false,
    outcome: "pending",
    provider: "Payment Gateway",
    message: "Withdrawal remains processing until confirmed by the payment gateway."
  };
}
function safeEqualStrings(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
function verifyGatewayWebhookRequest(params) {
  const flwHash = getFlwWebhookHash();
  const customSecret = getCustomGatewayConfig().webhookSecret;
  if (!flwHash && !customSecret) {
    return { configured: false, valid: false };
  }
  const verifHashHeader = params.headers["verif-hash"];
  const flwCandidate = Array.isArray(verifHashHeader) ? verifHashHeader[0] : verifHashHeader;
  if (flwHash && typeof flwCandidate === "string" && safeEqualStrings(flwCandidate, flwHash)) {
    return { configured: true, valid: true };
  }
  const secretHeader = params.headers["x-webhook-secret"];
  const secretCandidate = Array.isArray(secretHeader) ? secretHeader[0] : secretHeader;
  if (customSecret && typeof secretCandidate === "string" && safeEqualStrings(secretCandidate, customSecret)) {
    return { configured: true, valid: true };
  }
  const sigHeader = params.headers["x-gateway-signature"];
  const sigCandidate = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
  if (customSecret && typeof sigCandidate === "string") {
    const cleanSig = sigCandidate.replace(/^sha256=/i, "").trim();
    const expectedHmac = crypto.createHmac("sha256", customSecret).update(params.rawBody).digest("hex");
    if (safeEqualStrings(cleanSig, expectedHmac)) {
      return { configured: true, valid: true };
    }
  }
  return { configured: true, valid: false };
}

// server/apiApp.ts
var WS_READY_OPEN = 1;
var ADMIN_ACCOUNT_ID = "__admin__";
var IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.VERCEL_ENV || process.env.NOW_REGION || process.env.AWS_LAMBDA_FUNCTION_NAME
);
var LOCAL_DATA_DIR = path.resolve(process.cwd(), ".data");
var TMP_DATA_DIR = path.resolve("/tmp", "glow-uganda-data");
var BUNDLED_STORE_PATH = path.resolve(LOCAL_DATA_DIR, "glow-uganda-store.json");
var activeDataDir = IS_SERVERLESS ? TMP_DATA_DIR : LOCAL_DATA_DIR;
function getStorePath() {
  return path.join(activeDataDir, "glow-uganda-store.json");
}
var COOKIE_NAME = "glow_uganda_session";
function ensureDataDir() {
  try {
    if (!fs.existsSync(activeDataDir)) {
      fs.mkdirSync(activeDataDir, { recursive: true });
    }
    return true;
  } catch (err) {
    if (activeDataDir !== TMP_DATA_DIR) {
      try {
        activeDataDir = TMP_DATA_DIR;
        if (!fs.existsSync(activeDataDir)) {
          fs.mkdirSync(activeDataDir, { recursive: true });
        }
        return true;
      } catch (tmpErr) {
        console.error("Failed to create fallback /tmp data directory:", tmpErr);
        return false;
      }
    }
    console.error("Failed to create data directory:", err);
    return false;
  }
}
function hashPassword(password, salt) {
  const usedSalt = salt || crypto2.randomBytes(16).toString("hex");
  const hash = crypto2.scryptSync(password, usedSalt, 64).toString("hex");
  return { hash, salt: usedSalt };
}
function verifyPassword(password, hash, salt) {
  const candidate = crypto2.scryptSync(password, salt, 64);
  const stored = Buffer.from(hash, "hex");
  if (candidate.length !== stored.length) return false;
  return crypto2.timingSafeEqual(candidate, stored);
}
var REFERRAL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generateReferralCode(existingCodes) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    let code = "";
    for (let i = 0; i < 6; i += 1) {
      code += REFERRAL_ALPHABET[crypto2.randomInt(0, REFERRAL_ALPHABET.length)];
    }
    if (!existingCodes || !existingCodes.has(code)) {
      return code;
    }
  }
  return crypto2.randomBytes(3).toString("hex").toUpperCase();
}
function generateReference(prefix) {
  return `${prefix}-${crypto2.randomBytes(3).toString("hex").toUpperCase()}`;
}
function normalizePhone(phone) {
  return phone.replace(/[\s\-()]/g, "").replace(/^0+/, "");
}
function maskPhone(countryCode, phone) {
  const clean = normalizePhone(phone);
  if (clean.length <= 4) return `${countryCode} ${clean}`;
  return `${countryCode} ${clean.slice(0, 3)}\u2022\u2022\u2022${clean.slice(-3)}`;
}
function createInitialStore() {
  const demoId = "user_glow_uganda_demo";
  const demoPassword = hashPassword("glowdemo");
  const now = Date.now();
  const oneDayAgo = new Date(now - 26 * 60 * 60 * 1e3).toISOString();
  const threeDaysAgo = new Date(now - 74 * 60 * 60 * 1e3).toISOString();
  const fiveDaysAgo = new Date(now - 120 * 60 * 60 * 1e3).toISOString();
  const demoUser = {
    id: demoId,
    fullName: "Samuel Okello",
    email: "samuel.okello@example.com",
    countryCode: "+256",
    phone: "772104820",
    referralCode: "GLW842",
    referredBy: null,
    bonusWallet: GLOW_FUNDING_RULES.welcomeBonus + GLOW_FUNDING_RULES.dailyCheckInBonus,
    withdrawableWallet: 24300,
    boundWithdrawAccount: {
      method: "MTN Mobile Money",
      accountNumber: "0772104820",
      accountName: "Samuel Okello",
      boundAt: fiveDaysAgo
    },
    lastCheckInAt: oneDayAgo,
    createdAt: fiveDaysAgo,
    passwordHash: demoPassword.hash,
    passwordSalt: demoPassword.salt
  };
  const usedCodes = /* @__PURE__ */ new Set([demoUser.referralCode]);
  return {
    secret: process.env.SESSION_SECRET || crypto2.randomBytes(32).toString("hex"),
    adminAccount: {
      referralCode: generateReferralCode(usedCodes),
      withdrawableWallet: 0,
      claimedMilestones: []
    },
    users: [demoUser],
    activePlans: {
      [demoId]: [
        {
          id: "plan_demo_1",
          planId: "glow-radiance-bar-soap",
          rank: 1,
          productName: "GLOW Radiance Bar Soap",
          investAmount: 15e3,
          dailyIncome: 3e3,
          cycleDays: 60,
          daysClaimed: 2,
          totalEarned: 6e3,
          activatedAt: threeDaysAgo,
          lastClaimedAt: oneDayAgo,
          status: "Active"
        },
        {
          id: "plan_demo_2",
          planId: "glow-vitamin-c-serum",
          rank: 2,
          productName: "GLOW Vitamin C Serum",
          investAmount: 3e4,
          dailyIncome: 6e3,
          cycleDays: 60,
          daysClaimed: 1,
          totalEarned: 6e3,
          activatedAt: threeDaysAgo,
          lastClaimedAt: oneDayAgo,
          status: "Active"
        }
      ]
    },
    transactions: {
      [demoId]: [
        {
          id: "tx_ug_1",
          type: "Welcome Bonus",
          amount: 2e3,
          walletAffected: "Bonus Wallet",
          method: "GLOW UGANDA Welcome",
          reference: "GLW-REG2000",
          status: "Completed",
          createdAt: fiveDaysAgo,
          note: "Welcome Bonus (2,000 UGX)"
        },
        {
          id: "tx_ug_2",
          type: "Deposit",
          amount: 5e4,
          walletAffected: "Withdrawable Wallet",
          method: "MTN Mobile Money",
          reference: "DEP-84A219",
          status: "Completed",
          createdAt: threeDaysAgo,
          note: "Verified deposit via MTN Mobile Money"
        },
        {
          id: "tx_ug_3",
          type: "Product Activation",
          amount: -45e3,
          walletAffected: "Withdrawable Wallet",
          method: "GLOW Radiance Bar Soap & Vitamin C Serum",
          reference: "PRD-102938",
          status: "Completed",
          createdAt: threeDaysAgo,
          note: "Activated GLOW Radiance Bar Soap (15,000) & Vitamin C Serum (30,000)"
        },
        {
          id: "tx_ug_4",
          type: "Daily Income",
          amount: 9e3,
          walletAffected: "Withdrawable Wallet",
          method: "60-Day Product Cycle",
          reference: "INC-29C410",
          status: "Completed",
          createdAt: oneDayAgo,
          note: "Daily product income credited"
        },
        {
          id: "tx_ug_5",
          type: "Daily Check-in",
          amount: 200,
          walletAffected: "Bonus Wallet",
          method: "GLOW UGANDA Check-in",
          reference: "CHK-501A88",
          status: "Completed",
          createdAt: oneDayAgo,
          note: "Daily check-in reward (+200 UGX \xB7 Withdrawable after deposit)"
        },
        {
          id: "tx_ug_6",
          type: "Referral Bonus",
          amount: 6e3,
          walletAffected: "Withdrawable Wallet",
          method: "Level 1 (20%)",
          reference: "REF-901E22",
          status: "Completed",
          createdAt: oneDayAgo,
          note: "20% commission from Grace Namukasa (GLOW Vitamin C Serum)"
        }
      ]
    },
    team: {
      [demoId]: [
        {
          id: "team_1",
          fullName: "Grace Namukasa",
          phoneMasked: "+256 704\u2022\u2022\u2022118",
          tier: 1,
          joinedAt: threeDaysAgo,
          activePlansCount: 1,
          commissionEarned: 6e3
        },
        {
          id: "team_2",
          fullName: "Daniel Kiggundu",
          phoneMasked: "+256 782\u2022\u2022\u2022904",
          tier: 2,
          joinedAt: oneDayAgo,
          activePlansCount: 1,
          commissionEarned: 600
        }
      ]
    },
    tickets: {
      [demoId]: [
        {
          id: "tkt_ug_1",
          topic: "Withdrawals",
          subject: "Withdrawal schedule & 15% fee",
          message: "Please confirm daily withdrawal hours and processing fee.",
          status: "Resolved",
          createdAt: threeDaysAgo,
          reply: "GLOW UGANDA withdrawals are available daily from 9am - 9pm starting at 3,000 UGX with a 15% withdrawal fee."
        }
      ]
    }
  };
}
function ensureAdminAccount(targetStore) {
  const existingUserCodes = new Set(
    (targetStore.users || []).map((u) => u.referralCode).filter(Boolean)
  );
  if (!targetStore.adminAccount) {
    targetStore.adminAccount = {
      referralCode: generateReferralCode(existingUserCodes),
      withdrawableWallet: 0,
      claimedMilestones: []
    };
  } else {
    if (!targetStore.adminAccount.referralCode || existingUserCodes.has(targetStore.adminAccount.referralCode)) {
      targetStore.adminAccount.referralCode = generateReferralCode(existingUserCodes);
    }
    if (!Number.isFinite(targetStore.adminAccount.withdrawableWallet)) {
      targetStore.adminAccount.withdrawableWallet = 0;
    }
    if (!Array.isArray(targetStore.adminAccount.claimedMilestones)) {
      targetStore.adminAccount.claimedMilestones = [];
    }
  }
  targetStore.team = targetStore.team || {};
  targetStore.team[ADMIN_ACCOUNT_ID] = targetStore.team[ADMIN_ACCOUNT_ID] || [];
  targetStore.transactions = targetStore.transactions || {};
  targetStore.transactions[ADMIN_ACCOUNT_ID] = targetStore.transactions[ADMIN_ACCOUNT_ID] || [];
  return targetStore.adminAccount;
}
function loadStore() {
  ensureDataDir();
  const currentStorePath = getStorePath();
  if (!fs.existsSync(currentStorePath)) {
    if (IS_SERVERLESS && fs.existsSync(BUNDLED_STORE_PATH)) {
      try {
        const bundledRaw = fs.readFileSync(BUNDLED_STORE_PATH, "utf8");
        const bundled = JSON.parse(bundledRaw);
        bundled.chats = bundled.chats || {};
        bundled.chatLastReadByAdmin = bundled.chatLastReadByAdmin || {};
        bundled.chatLastReadByInvestor = bundled.chatLastReadByInvestor || {};
        ensureAdminAccount(bundled);
        if (process.env.SESSION_SECRET) {
          bundled.secret = process.env.SESSION_SECRET;
        }
        try {
          fs.writeFileSync(currentStorePath, JSON.stringify(bundled, null, 2), "utf8");
        } catch (writeErr) {
          console.error("Non-fatal store seed write error:", writeErr);
        }
        return bundled;
      } catch {
      }
    }
    const initial = createInitialStore();
    initial.chats = {};
    initial.chatLastReadByAdmin = {};
    initial.chatLastReadByInvestor = {};
    ensureAdminAccount(initial);
    try {
      fs.writeFileSync(currentStorePath, JSON.stringify(initial, null, 2), "utf8");
    } catch (writeErr) {
      console.error("Non-fatal initial store write error:", writeErr);
    }
    return initial;
  }
  try {
    const raw = fs.readFileSync(currentStorePath, "utf8");
    const parsed = JSON.parse(raw);
    parsed.chats = parsed.chats || {};
    parsed.chatLastReadByAdmin = parsed.chatLastReadByAdmin || {};
    parsed.chatLastReadByInvestor = parsed.chatLastReadByInvestor || {};
    const hadAdminAccount = Boolean(parsed.adminAccount?.referralCode);
    ensureAdminAccount(parsed);
    const demoUser = parsed.users?.find((u) => u.id === "user_glow_uganda_demo");
    if (demoUser && !demoUser.boundWithdrawAccount) {
      demoUser.boundWithdrawAccount = {
        method: "MTN Mobile Money",
        accountNumber: "0772104820",
        accountName: demoUser.fullName,
        boundAt: demoUser.createdAt || (/* @__PURE__ */ new Date()).toISOString()
      };
    }
    if (!hadAdminAccount) {
      try {
        fs.writeFileSync(currentStorePath, JSON.stringify(parsed, null, 2), "utf8");
      } catch (writeErr) {
        console.error("Non-fatal admin account migration write error:", writeErr);
      }
    }
    return parsed;
  } catch {
    const initial = createInitialStore();
    initial.chats = {};
    initial.chatLastReadByAdmin = {};
    initial.chatLastReadByInvestor = {};
    ensureAdminAccount(initial);
    try {
      fs.writeFileSync(currentStorePath, JSON.stringify(initial, null, 2), "utf8");
    } catch (writeErr) {
      console.error("Non-fatal fallback store write error:", writeErr);
    }
    return initial;
  }
}
var storeInstance = null;
var store = void 0;
function getStore() {
  if (!storeInstance) {
    storeInstance = loadStore();
    store = storeInstance;
    if (settleAllUsersDailyIncome()) {
      saveStore(storeInstance);
    }
  }
  return storeInstance;
}
function saveStore(targetStore = getStore()) {
  const serialized = JSON.stringify(targetStore, null, 2);
  if (!ensureDataDir()) return;
  const targetPath = getStorePath();
  const tmpPath = `${targetPath}.tmp`;
  try {
    fs.writeFileSync(tmpPath, serialized, "utf8");
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    if (activeDataDir !== TMP_DATA_DIR) {
      activeDataDir = TMP_DATA_DIR;
      if (ensureDataDir()) {
        try {
          const fallbackPath = getStorePath();
          const fallbackTmp = `${fallbackPath}.tmp`;
          fs.writeFileSync(fallbackTmp, serialized, "utf8");
          fs.renameSync(fallbackTmp, fallbackPath);
          return;
        } catch (fallbackErr) {
          console.error("Failed to persist store to /tmp fallback:", fallbackErr);
          return;
        }
      }
    }
    console.error("Failed to persist store to disk (keeping in-memory state):", err);
  }
}
var DAILY_CYCLE_MS = 24 * 60 * 60 * 1e3;
var DEPOSIT_EXPIRY_MS = 5 * 60 * 1e3;
function expireStaleDepositsForUser(userId) {
  const list = store.transactions[userId] || [];
  if (list.length === 0) return false;
  const nowMs = Date.now();
  let changed = false;
  for (const tx of list) {
    if (tx.type !== "Deposit" || tx.status !== "Pending") continue;
    const createdMs = new Date(tx.createdAt).getTime();
    if (!tx.expiresAt && Number.isFinite(createdMs)) {
      tx.expiresAt = new Date(createdMs + DEPOSIT_EXPIRY_MS).toISOString();
      changed = true;
    }
    const expiresMs = tx.expiresAt ? new Date(tx.expiresAt).getTime() : createdMs + DEPOSIT_EXPIRY_MS;
    if (Number.isFinite(expiresMs) && nowMs >= expiresMs) {
      tx.status = "Expired";
      tx.gatewayStatus = "EXPIRED";
      tx.note = `Deposit request expired after 5 minutes without PIN approval (${tx.phoneNumber || tx.method})`;
      changed = true;
    }
  }
  return changed;
}
function expireAllStaleDeposits() {
  let changed = false;
  for (const user of store.users) {
    if (expireStaleDepositsForUser(user.id)) {
      changed = true;
    }
  }
  return changed;
}
function settleAutomaticDailyIncomeForUser(user) {
  if (user.banned) return false;
  const plans = store.activePlans[user.id] || [];
  if (plans.length === 0) return false;
  const nowMs = Date.now();
  let changed = false;
  for (const plan of plans) {
    if (plan.status !== "Active" || plan.daysClaimed >= plan.cycleDays) continue;
    const lastMs = new Date(plan.lastClaimedAt).getTime();
    if (!Number.isFinite(lastMs)) continue;
    const elapsedMs = nowMs - lastMs;
    if (elapsedMs < DAILY_CYCLE_MS) continue;
    const remainingDays = plan.cycleDays - plan.daysClaimed;
    const dueDays = Math.min(remainingDays, Math.floor(elapsedMs / DAILY_CYCLE_MS));
    if (dueDays <= 0) continue;
    store.transactions[user.id] = store.transactions[user.id] || [];
    for (let d = 1; d <= dueDays; d += 1) {
      plan.daysClaimed += 1;
      plan.totalEarned += plan.dailyIncome;
      user.withdrawableWallet += plan.dailyIncome;
      const creditIso = new Date(lastMs + d * DAILY_CYCLE_MS).toISOString();
      store.transactions[user.id].unshift({
        id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
        type: "Daily Income",
        amount: plan.dailyIncome,
        walletAffected: "Withdrawable Wallet",
        method: `${plan.productName} (Day ${plan.daysClaimed}/${plan.cycleDays})`,
        reference: generateReference("INC"),
        status: "Completed",
        createdAt: creditIso,
        note: `Automatic 24h income from ${plan.productName} credited (Day ${plan.daysClaimed}/${plan.cycleDays})`
      });
    }
    plan.lastClaimedAt = new Date(lastMs + dueDays * DAILY_CYCLE_MS).toISOString();
    if (plan.daysClaimed >= plan.cycleDays) {
      plan.status = "Completed";
    }
    changed = true;
  }
  if (changed) {
    store.transactions[user.id].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  return changed;
}
function settleAllUsersDailyIncome() {
  let changed = false;
  for (const user of store.users) {
    if (settleAutomaticDailyIncomeForUser(user)) {
      changed = true;
    }
  }
  return changed;
}
function signToken(userId) {
  const currentStore = getStore();
  const payload = Buffer.from(JSON.stringify({ uid: userId, iat: Date.now() })).toString("base64url");
  const sig = crypto2.createHmac("sha256", currentStore.secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function verifyToken(token) {
  const currentStore = getStore();
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto2.createHmac("sha256", currentStore.secret).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto2.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof decoded.uid === "string" ? decoded.uid : null;
  } catch {
    return null;
  }
}
function getEnvAdminPasscode() {
  const raw = process.env.ADMIN_PASSCODE?.trim();
  return raw && raw.length >= 4 ? raw : null;
}
function verifyEnvAdminPasscode(candidate, expected) {
  const a = crypto2.createHash("sha256").update(candidate).digest();
  const b = crypto2.createHash("sha256").update(expected).digest();
  return crypto2.timingSafeEqual(a, b);
}
function signAdminToken() {
  const currentStore = getStore();
  const payload = Buffer.from(JSON.stringify({ role: "admin", iat: Date.now() })).toString("base64url");
  const sig = crypto2.createHmac("sha256", currentStore.secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function verifyAdminToken(token) {
  const currentStore = getStore();
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto2.createHmac("sha256", currentStore.secret).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto2.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const maxAgeMs = 12 * 60 * 60 * 1e3;
    return decoded.role === "admin" && typeof decoded.iat === "number" && Date.now() - decoded.iat < maxAgeMs;
  } catch {
    return false;
  }
}
function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  const result = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        result[k] = decodeURIComponent(v);
      } catch {
        result[k] = v;
      }
    }
  }
  return result;
}
function hasSuccessfulDeposit(userId) {
  return (store.transactions[userId] || []).some(
    (t) => t.type === "Deposit" && (t.status === "Approved" || t.status === "Completed")
  );
}
function hasVipPlan(userId) {
  return (store.activePlans[userId] || []).length > 0;
}
function getUgandaDayKey(dateOrMs) {
  const date = typeof dateOrMs === "number" ? new Date(dateOrMs) : new Date(dateOrMs);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Kampala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}
function findReferrerNode(code) {
  if (!code) return null;
  const adminAcc = ensureAdminAccount(store);
  if (adminAcc.referralCode === code) {
    return {
      kind: "admin",
      id: ADMIN_ACCOUNT_ID,
      referralCode: adminAcc.referralCode,
      referredBy: null
    };
  }
  const refUser = store.users.find((u) => u.referralCode === code);
  if (!refUser) return null;
  return {
    kind: "user",
    id: refUser.id,
    referralCode: refUser.referralCode,
    referredBy: refUser.referredBy,
    user: refUser
  };
}
function computeTeamInvestmentForCode(rootCode, ownerId) {
  const visitedUserIds = /* @__PURE__ */ new Set();
  let frontierCodes = [rootCode];
  let teamInvestment = 0;
  let downlineUsersCount = 0;
  for (let tier = 0; tier < 3; tier += 1) {
    if (frontierCodes.length === 0) break;
    const codeSet = new Set(frontierCodes);
    const nextCodes = [];
    for (const candidate of store.users) {
      if (candidate.id === ownerId || visitedUserIds.has(candidate.id)) continue;
      if (!candidate.referredBy || !codeSet.has(candidate.referredBy)) continue;
      visitedUserIds.add(candidate.id);
      downlineUsersCount += 1;
      const plans = store.activePlans[candidate.id] || [];
      teamInvestment += plans.reduce((sum, p) => sum + p.investAmount, 0);
      nextCodes.push(candidate.referralCode);
    }
    frontierCodes = nextCodes;
  }
  const teamRosterLength = (store.team[ownerId] || []).length;
  return {
    teamInvestment,
    teamSize: Math.max(downlineUsersCount, teamRosterLength)
  };
}
function sanitizeUser(u) {
  const { passwordHash: _ph, passwordSalt: _ps, ...publicProfile } = u;
  return {
    ...publicProfile,
    hasSuccessfulDeposit: hasSuccessfulDeposit(u.id),
    hasVipPlan: hasVipPlan(u.id),
    withdrawRestricted: Boolean(u.withdrawRestricted),
    banned: Boolean(u.banned),
    boundWithdrawAccount: u.boundWithdrawAccount ?? null,
    claimedMilestones: Array.isArray(u.claimedMilestones) ? u.claimedMilestones : []
  };
}
function buildDashboard(user) {
  const incomeChanged = settleAutomaticDailyIncomeForUser(user);
  const expiredChanged = expireStaleDepositsForUser(user.id);
  if (incomeChanged || expiredChanged) {
    saveStore(store);
  }
  const { teamInvestment } = computeTeamInvestmentForCode(user.referralCode, user.id);
  const claimedMilestones = Array.isArray(user.claimedMilestones) ? user.claimedMilestones : [];
  return {
    user: sanitizeUser(user),
    activePlans: store.activePlans[user.id] || [],
    transactions: (store.transactions[user.id] || []).slice(0, 80),
    team: store.team[user.id] || [],
    tickets: store.tickets[user.id] || [],
    teamInvestment,
    claimedMilestones
  };
}
function syncReferrerTeamCount(targetUser, delta) {
  let currentRefCode = targetUser.referredBy;
  const seenRefIds = /* @__PURE__ */ new Set();
  for (const tier of [1, 2, 3]) {
    if (!currentRefCode) break;
    const node = findReferrerNode(currentRefCode);
    if (!node || seenRefIds.has(node.id)) break;
    seenRefIds.add(node.id);
    const memberRecord = (store.team[node.id] || []).find(
      (m) => m.fullName === targetUser.fullName && m.tier === tier
    );
    if (memberRecord) {
      memberRecord.activePlansCount = Math.max(0, memberRecord.activePlansCount + delta);
    }
    currentRefCode = node.referredBy;
  }
}
function buildAdminOverview() {
  const incomeChanged = settleAllUsersDailyIncome();
  const expiredChanged = expireAllStaleDeposits();
  if (incomeChanged || expiredChanged) {
    saveStore(store);
  }
  let totalDeposit = 0;
  let totalWithdraw = 0;
  let totalMembersInvested = 0;
  const investors = store.users.map((u) => {
    const plans = store.activePlans[u.id] || [];
    const txs = store.transactions[u.id] || [];
    const teamList = store.team[u.id] || [];
    const userDeposited = txs.filter((t) => t.type === "Deposit" && (t.status === "Approved" || t.status === "Completed")).reduce((sum, t) => sum + Math.max(0, t.amount), 0);
    const userWithdrawn = txs.filter((t) => t.type === "Withdrawal" && t.status !== "Failed").reduce((sum, t) => sum + Math.abs(t.amount), 0);
    const userInvested = plans.reduce((sum, p) => sum + p.investAmount, 0);
    totalDeposit += userDeposited;
    totalWithdraw += userWithdrawn;
    if (plans.length > 0) {
      totalMembersInvested += 1;
    }
    return {
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      countryCode: u.countryCode,
      phone: u.phone,
      referralCode: u.referralCode,
      referredBy: u.referredBy,
      bonusWallet: u.bonusWallet,
      withdrawableWallet: u.withdrawableWallet,
      withdrawRestricted: Boolean(u.withdrawRestricted),
      banned: Boolean(u.banned),
      boundWithdrawAccount: u.boundWithdrawAccount ?? null,
      createdAt: u.createdAt,
      totalDeposited: userDeposited,
      totalWithdrawn: userWithdrawn,
      totalInvested: userInvested,
      totalInvitedMembers: teamList.length,
      totalInvitedInvestors: teamList.filter((m) => m.activePlansCount > 0).length,
      activePlans: plans
    };
  });
  const adminAcc = ensureAdminAccount(store);
  const adminTeamStats = computeTeamInvestmentForCode(adminAcc.referralCode, ADMIN_ACCOUNT_ID);
  return {
    metrics: {
      totalMembersRegistered: store.users.length,
      totalMembersInvested,
      totalDeposit,
      totalWithdraw
    },
    investors,
    adminReferral: {
      referralCode: adminAcc.referralCode,
      referralEarnings: adminAcc.withdrawableWallet,
      teamInvestment: adminTeamStats.teamInvestment,
      teamSize: adminTeamStats.teamSize,
      claimedMilestones: adminAcc.claimedMilestones,
      team: store.team[ADMIN_ACCOUNT_ID] || [],
      transactions: (store.transactions[ADMIN_ACCOUNT_ID] || []).slice(0, 60)
    }
  };
}
function sendJson(res, status, payload) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}
function appendSetCookie(res, cookieValue) {
  const existing = res.getHeader("Set-Cookie");
  if (!existing) {
    res.setHeader("Set-Cookie", cookieValue);
  } else if (Array.isArray(existing)) {
    res.setHeader("Set-Cookie", [...existing, cookieValue]);
  } else {
    res.setHeader("Set-Cookie", [String(existing), cookieValue]);
  }
}
function isSecureRequest(req) {
  const protoHeader = req.headers["x-forwarded-proto"];
  if (typeof protoHeader === "string" && protoHeader.split(",")[0].trim() === "https") {
    return true;
  }
  return Boolean(req.socket?.encrypted);
}
function setSessionCookie(req, res, token) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Max-Age=604800",
    "Path=/",
    "HttpOnly",
    "SameSite=Lax"
  ];
  if (isSecureRequest(req)) {
    parts.push("Secure");
  }
  appendSetCookie(res, parts.join("; "));
}
function clearSessionCookie(res) {
  appendSetCookie(res, `${COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`);
}
function authenticateInvestor(req, res) {
  const cookies = parseCookies(req);
  const authHeader = req.headers.authorization;
  const bearer = typeof authHeader === "string" && authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : void 0;
  const token = bearer || cookies[COOKIE_NAME];
  if (!token) {
    sendJson(res, 401, { error: "Authentication required." });
    return null;
  }
  const userId = verifyToken(token);
  if (!userId) {
    sendJson(res, 401, { error: "Invalid or expired session." });
    return null;
  }
  const user = store.users.find((u) => u.id === userId);
  if (!user) {
    clearSessionCookie(res);
    sendJson(res, 401, { error: "Account not found." });
    return null;
  }
  if (user.banned) {
    clearSessionCookie(res);
    sendJson(res, 403, { error: "This account has been banned by GLOW UGANDA Admin." });
    return null;
  }
  return user;
}
function authenticateAdmin(req, res) {
  const authHeader = req.headers.authorization;
  const bearer = typeof authHeader === "string" && authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : void 0;
  if (!bearer || !verifyAdminToken(bearer)) {
    sendJson(res, 401, { error: "Admin authentication required." });
    return false;
  }
  return true;
}
var MAX_BODY_BYTES = 1024 * 1024;
async function readJsonBody(req) {
  if (req.body !== void 0) {
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString("utf8");
      if (!text.trim()) return { body: {}, rawBody: text };
      const parsed = JSON.parse(text);
      return { body: parsed && typeof parsed === "object" ? parsed : {}, rawBody: text };
    }
    if (typeof req.body === "string") {
      if (!req.body.trim()) return { body: {}, rawBody: req.body };
      const parsed = JSON.parse(req.body);
      return { body: parsed && typeof parsed === "object" ? parsed : {}, rawBody: req.body };
    }
    if (typeof req.body === "object" && req.body !== null) {
      const raw = typeof req.rawBody === "string" ? req.rawBody : JSON.stringify(req.body);
      return { body: req.body, rawBody: raw };
    }
  }
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      const err = new Error("Request payload too large.");
      err.status = 413;
      throw err;
    }
    chunks.push(buf);
  }
  const rawBody = Buffer.concat(chunks).toString("utf8");
  if (!rawBody.trim()) {
    return { body: {}, rawBody };
  }
  try {
    const parsed = JSON.parse(rawBody);
    return { body: parsed && typeof parsed === "object" ? parsed : {}, rawBody };
  } catch {
    const err = new Error("Invalid JSON request payload.");
    err.status = 400;
    throw err;
  }
}
function createApiApp(options) {
  getStore();
  const investorSockets = options?.investorSockets ?? /* @__PURE__ */ new Map();
  const adminSockets = options?.adminSockets ?? /* @__PURE__ */ new Set();
  const sendWs = (ws, payload) => {
    if (ws.readyState === WS_READY_OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };
  const disconnectInvestorSockets = (userId) => {
    const sockets = investorSockets.get(userId);
    if (sockets) {
      for (const sock of sockets) {
        sock.close(4003, "Account unavailable");
      }
      investorSockets.delete(userId);
    }
    for (const sock of adminSockets) {
      sendWs(sock, { type: "presence:investor", userId, online: false });
    }
  };
  const syncBackgroundTasks = () => {
    const incomeChanged = settleAllUsersDailyIncome();
    const expiredChanged = expireAllStaleDeposits();
    if (incomeChanged || expiredChanged) {
      saveStore(store);
    }
  };
  const getInvestorChatState = (userId) => {
    store.chats = store.chats || {};
    store.chatLastReadByInvestor = store.chatLastReadByInvestor || {};
    const messages = store.chats[userId] || [];
    const lastRead = store.chatLastReadByInvestor[userId];
    const lastReadMs = lastRead ? new Date(lastRead).getTime() : 0;
    const unreadCount = messages.filter(
      (m) => m.senderRole === "admin" && new Date(m.createdAt).getTime() > lastReadMs
    ).length;
    return {
      messages,
      adminOnline: adminSockets.size > 0,
      unreadCount
    };
  };
  const buildAdminChatThreads = () => {
    store.chats = store.chats || {};
    store.chatLastReadByAdmin = store.chatLastReadByAdmin || {};
    const threads = store.users.map((u) => {
      const messages = store.chats[u.id] || [];
      const lastRead = store.chatLastReadByAdmin[u.id];
      const lastReadMs = lastRead ? new Date(lastRead).getTime() : 0;
      const unreadCount = messages.filter(
        (m) => m.senderRole === "investor" && new Date(m.createdAt).getTime() > lastReadMs
      ).length;
      const lastMsg = messages[messages.length - 1];
      return {
        userId: u.id,
        fullName: u.fullName,
        countryCode: u.countryCode,
        phone: u.phone,
        withdrawableWallet: u.withdrawableWallet,
        bonusWallet: u.bonusWallet,
        hasVipPlan: hasVipPlan(u.id),
        online: (investorSockets.get(u.id)?.size || 0) > 0,
        unreadCount,
        lastMessageAt: lastMsg ? lastMsg.createdAt : null,
        messages
      };
    });
    threads.sort((a, b) => {
      if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
      const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      if (aTime !== bTime) return bTime - aTime;
      return a.fullName.localeCompare(b.fullName);
    });
    return threads;
  };
  const appendAndBroadcastChatMessage = (params) => {
    store.chats = store.chats || {};
    store.chatLastReadByAdmin = store.chatLastReadByAdmin || {};
    store.chatLastReadByInvestor = store.chatLastReadByInvestor || {};
    store.chats[params.userId] = store.chats[params.userId] || [];
    const existing = params.clientMessageId ? store.chats[params.userId].find((m) => m.clientMessageId === params.clientMessageId) : void 0;
    if (existing) {
      return existing;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const message = {
      id: `msg_${crypto2.randomBytes(6).toString("hex")}`,
      clientMessageId: params.clientMessageId,
      userId: params.userId,
      senderRole: params.senderRole,
      senderName: params.senderName,
      text: params.text,
      createdAt: nowIso
    };
    store.chats[params.userId].push(message);
    if (store.chats[params.userId].length > 300) {
      store.chats[params.userId] = store.chats[params.userId].slice(-300);
    }
    if (params.senderRole === "admin") {
      store.chatLastReadByAdmin[params.userId] = nowIso;
    } else {
      store.chatLastReadByInvestor[params.userId] = nowIso;
    }
    saveStore(store);
    const payload = {
      type: "chat:message",
      userId: params.userId,
      message,
      adminOnline: adminSockets.size > 0
    };
    const userSet = investorSockets.get(params.userId);
    if (userSet) {
      for (const sock of userSet) {
        sendWs(sock, payload);
      }
    }
    for (const sock of adminSockets) {
      sendWs(sock, payload);
    }
    return message;
  };
  const handleRequest = async (req, res) => {
    try {
      const method = (req.method || "GET").toUpperCase();
      const parsedUrl = new URL(req.url || "/", "http://localhost");
      const rewrittenPath = parsedUrl.searchParams.get("__path");
      const pathname = rewrittenPath ? rewrittenPath.startsWith("/") ? rewrittenPath.split("?")[0] : `/${rewrittenPath.split("?")[0]}` : parsedUrl.pathname;
      const needsBody = method === "POST" || method === "PATCH" || method === "PUT";
      const { body, rawBody } = needsBody ? await readJsonBody(req) : { body: {}, rawBody: "" };
      if (method === "GET" && pathname === "/api/health") {
        sendJson(res, 200, { ok: true });
        return;
      }
      if (method === "POST" && pathname === "/api/auth/register") {
        const { fullName, email, countryCode, phone, password, confirmPassword, referralCode } = body;
        if (typeof fullName !== "string" || fullName.trim().length < 2) {
          sendJson(res, 400, { error: "Please enter your full name (at least 2 characters)." });
          return;
        }
        if (typeof countryCode !== "string" || !countryCode.startsWith("+")) {
          sendJson(res, 400, { error: "Please select a valid country code." });
          return;
        }
        if (typeof phone !== "string" || normalizePhone(phone).length < 7) {
          sendJson(res, 400, { error: "Please enter a valid phone number." });
          return;
        }
        if (typeof password !== "string" || password.length < 6) {
          sendJson(res, 400, { error: "Password must be at least 6 characters." });
          return;
        }
        if (confirmPassword !== void 0 && confirmPassword !== password) {
          sendJson(res, 400, {
            error: "Passwords do not match. Please enter the same password."
          });
          return;
        }
        const cleanEmail = typeof email === "string" ? email.trim() : "";
        if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          sendJson(res, 400, { error: "Recovery email format is invalid." });
          return;
        }
        const cleanPhone = normalizePhone(phone);
        const existing = store.users.find(
          (u) => u.countryCode === countryCode && u.phone === cleanPhone
        );
        if (existing) {
          sendJson(res, 409, { error: "An account with this phone number already exists." });
          return;
        }
        const adminAcc = ensureAdminAccount(store);
        const refCodeInput = typeof referralCode === "string" ? referralCode.trim().toUpperCase() : "";
        const level1Referrer = refCodeInput ? findReferrerNode(refCodeInput) : null;
        const { hash, salt } = hashPassword(password);
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        const userId = `user_${crypto2.randomBytes(6).toString("hex")}`;
        const usedCodes = new Set(store.users.map((u) => u.referralCode));
        usedCodes.add(adminAcc.referralCode);
        const newUser = {
          id: userId,
          fullName: fullName.trim(),
          email: cleanEmail,
          countryCode,
          phone: cleanPhone,
          referralCode: generateReferralCode(usedCodes),
          referredBy: level1Referrer ? level1Referrer.referralCode : null,
          bonusWallet: GLOW_FUNDING_RULES.welcomeBonus,
          withdrawableWallet: 0,
          claimedMilestones: [],
          lastCheckInAt: null,
          createdAt: nowIso,
          passwordHash: hash,
          passwordSalt: salt
        };
        store.users.push(newUser);
        store.activePlans[userId] = [];
        store.team[userId] = [];
        store.tickets[userId] = [];
        store.transactions[userId] = [
          {
            id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
            type: "Welcome Bonus",
            amount: GLOW_FUNDING_RULES.welcomeBonus,
            walletAffected: "Bonus Wallet",
            method: "GLOW UGANDA Welcome",
            reference: generateReference("GLW"),
            status: "Completed",
            createdAt: nowIso,
            note: "Welcome Bonus (2,000 UGX)"
          }
        ];
        const addTeamMember = (ownerId, tier) => {
          store.team[ownerId] = store.team[ownerId] || [];
          store.team[ownerId].unshift({
            id: `team_${crypto2.randomBytes(4).toString("hex")}`,
            fullName: newUser.fullName,
            phoneMasked: maskPhone(newUser.countryCode, newUser.phone),
            tier,
            joinedAt: nowIso,
            activePlansCount: 0,
            commissionEarned: 0
          });
        };
        let currentNode = level1Referrer;
        const seenRefIds = /* @__PURE__ */ new Set();
        for (const tier of [1, 2, 3]) {
          if (!currentNode || seenRefIds.has(currentNode.id)) break;
          seenRefIds.add(currentNode.id);
          addTeamMember(currentNode.id, tier);
          currentNode = currentNode.referredBy ? findReferrerNode(currentNode.referredBy) : null;
        }
        saveStore(store);
        const token = signToken(newUser.id);
        setSessionCookie(req, res, token);
        sendJson(res, 201, { ...buildDashboard(newUser), token });
        return;
      }
      if (method === "POST" && pathname === "/api/auth/login") {
        const { countryCode, phone, password } = body;
        if (typeof countryCode !== "string" || typeof phone !== "string" || typeof password !== "string") {
          sendJson(res, 400, { error: "Phone number and password are required." });
          return;
        }
        const cleanPhone = normalizePhone(phone);
        const user = store.users.find(
          (u) => u.countryCode === countryCode && u.phone === cleanPhone
        );
        if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
          sendJson(res, 401, { error: "Invalid phone number or password." });
          return;
        }
        if (user.banned) {
          sendJson(res, 403, { error: "This account has been banned by GLOW UGANDA Admin." });
          return;
        }
        const token = signToken(user.id);
        setSessionCookie(req, res, token);
        sendJson(res, 200, { ...buildDashboard(user), token });
        return;
      }
      if (method === "POST" && pathname === "/api/auth/demo") {
        const demoUser = store.users.find((u) => u.id === "user_glow_uganda_demo");
        if (!demoUser) {
          sendJson(res, 404, { error: "Demo account unavailable." });
          return;
        }
        if (demoUser.banned) {
          sendJson(res, 403, { error: "This account has been banned by GLOW UGANDA Admin." });
          return;
        }
        const token = signToken(demoUser.id);
        setSessionCookie(req, res, token);
        sendJson(res, 200, { ...buildDashboard(demoUser), token });
        return;
      }
      if (method === "POST" && pathname === "/api/auth/logout") {
        clearSessionCookie(res);
        sendJson(res, 200, { ok: true });
        return;
      }
      if (method === "GET" && pathname === "/api/auth/me") {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        sendJson(res, 200, buildDashboard(user));
        return;
      }
      if (method === "POST" && pathname === "/api/checkin") {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const cycleMs = 24 * 60 * 60 * 1e3;
        const nowMs = Date.now();
        if (user.lastCheckInAt) {
          const lastMs = new Date(user.lastCheckInAt).getTime();
          const elapsed = nowMs - lastMs;
          const sameDay = getUgandaDayKey(lastMs) === getUgandaDayKey(nowMs);
          if (elapsed < cycleMs || sameDay) {
            const hrsLeft = Math.max(1, Math.ceil((cycleMs - elapsed) / (60 * 60 * 1e3)));
            sendJson(res, 400, {
              error: `Daily check-in is limited to once a day and resets after 24 hours. Next 200 UGX check-in unlocks in ${hrsLeft}h.`
            });
            return;
          }
        }
        const bonus = GLOW_FUNDING_RULES.dailyCheckInBonus;
        const nowIso = new Date(nowMs).toISOString();
        user.bonusWallet += bonus;
        user.lastCheckInAt = nowIso;
        store.transactions[user.id] = store.transactions[user.id] || [];
        store.transactions[user.id].unshift({
          id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
          type: "Daily Check-in",
          amount: bonus,
          walletAffected: "Bonus Wallet",
          method: "GLOW UGANDA Check-in",
          reference: generateReference("CHK"),
          status: "Completed",
          createdAt: nowIso,
          note: "Daily check-in reward (+200 UGX \xB7 Resets after 24h \xB7 Withdrawable after deposit)"
        });
        saveStore(store);
        sendJson(res, 200, buildDashboard(user));
        return;
      }
      if (method === "PATCH" && pathname === "/api/profile") {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const { fullName, email } = body;
        if (typeof fullName === "string" && fullName.trim().length >= 2) {
          user.fullName = fullName.trim();
        }
        if (typeof email === "string") {
          const trimmed = email.trim();
          if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
            sendJson(res, 400, { error: "Invalid email format." });
            return;
          }
          user.email = trimmed;
        }
        saveStore(store);
        sendJson(res, 200, buildDashboard(user));
        return;
      }
      if (method === "POST" && pathname === "/api/profile/bind-withdraw") {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        if (user.boundWithdrawAccount) {
          sendJson(res, 409, {
            error: "Your withdrawal account is already bonded and can only be bound once."
          });
          return;
        }
        const { method: channel, accountNumber, accountName } = body;
        const allowedMethods = [
          "MTN Mobile Money",
          "Airtel Money",
          "Bank Account"
        ];
        if (typeof channel !== "string" || !allowedMethods.includes(channel)) {
          sendJson(res, 400, { error: "Select a valid withdrawal channel." });
          return;
        }
        const cleanNumber = typeof accountNumber === "string" ? accountNumber.trim() : "";
        if (cleanNumber.length < 6 || cleanNumber.length > 32) {
          sendJson(res, 400, { error: "Enter a valid mobile money or bank account number." });
          return;
        }
        if (channel !== "Bank Account" && cleanNumber.replace(/\D/g, "").length < 9) {
          sendJson(res, 400, {
            error: "Enter a valid mobile money phone number (at least 9 digits)."
          });
          return;
        }
        const cleanName = typeof accountName === "string" ? accountName.trim() : "";
        if (cleanName.length < 2 || cleanName.length > 80) {
          sendJson(res, 400, { error: "Enter the registered account holder name." });
          return;
        }
        user.boundWithdrawAccount = {
          method: channel,
          accountNumber: cleanNumber,
          accountName: cleanName,
          boundAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        saveStore(store);
        sendJson(res, 200, buildDashboard(user));
        return;
      }
      if (method === "POST" && pathname === "/api/wallet/deposit") {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const { amount, method: payMethod, phoneNumber, fullName, collectionEmail, accountRef } = body;
        const numAmount = Number(amount);
        if (!Number.isFinite(numAmount) || numAmount < GLOW_FUNDING_RULES.minDeposit || numAmount > 5e7) {
          sendJson(res, 400, {
            error: `Minimum deposit is ${GLOW_FUNDING_RULES.minDeposit.toLocaleString("en-US")} UGX (max 50,000,000 UGX).`
          });
          return;
        }
        const rawPhone = String(phoneNumber ?? accountRef ?? "").trim();
        const digitsOnly = rawPhone.replace(/\D/g, "");
        if (digitsOnly.length < 9 || digitsOnly.length > 13) {
          sendJson(res, 400, { error: "Enter a valid Uganda mobile money number (e.g. 0772104820)." });
          return;
        }
        const normalizedLocal = digitsOnly.startsWith("256") ? `0${digitsOnly.slice(3)}` : digitsOnly.startsWith("0") ? digitsOnly : `0${digitsOnly}`;
        let resolvedMethod = payMethod === "Airtel Money" ? "Airtel Money" : "MTN MoMo";
        if (/^0(77|78|76|39)/.test(normalizedLocal)) {
          resolvedMethod = "MTN MoMo";
        } else if (/^0(70|75|74|20)/.test(normalizedLocal)) {
          resolvedMethod = "Airtel Money";
        } else if (payMethod !== "MTN MoMo" && payMethod !== "Airtel Money") {
          sendJson(res, 400, { error: "Select MTN MoMo or Airtel Money." });
          return;
        }
        const cleanName = typeof fullName === "string" && fullName.trim().length >= 2 ? fullName.trim() : user.fullName;
        const cleanEmail = typeof collectionEmail === "string" && collectionEmail.trim().length > 0 ? collectionEmail.trim() : user.email || void 0;
        const rounded = Math.round(numAmount);
        const nowMs = Date.now();
        const createdAtIso = new Date(nowMs).toISOString();
        const expiresAtIso = new Date(nowMs + DEPOSIT_EXPIRY_MS).toISOString();
        const txId = `tx_${crypto2.randomBytes(5).toString("hex")}`;
        const tx = {
          id: txId,
          type: "Deposit",
          amount: rounded,
          walletAffected: "Withdrawable Wallet",
          method: resolvedMethod,
          reference: generateReference("DEP"),
          status: "Pending",
          createdAt: createdAtIso,
          expiresAt: expiresAtIso,
          note: `Awaiting ${resolvedMethod} PIN confirmation via payment gateway on ${normalizedLocal} (${cleanName}) \xB7 Expires in 5 mins`,
          phoneNumber: normalizedLocal,
          accountName: cleanName,
          collectionEmail: cleanEmail,
          gatewayStatus: "PENDING_PIN"
        };
        const gw = await initiateGatewayDeposit({
          tx,
          email: cleanEmail,
          phoneNumber: normalizedLocal,
          fullName: cleanName
        });
        if (gw.configured && !gw.accepted) {
          sendJson(res, 400, { error: gw.message });
          return;
        }
        tx.gatewayProvider = gw.provider;
        if (gw.gatewayTxId) {
          tx.gatewayTxId = gw.gatewayTxId;
        }
        store.transactions[user.id] = store.transactions[user.id] || [];
        store.transactions[user.id].unshift(tx);
        saveStore(store);
        sendJson(res, 200, { ...buildDashboard(user), pendingRequestId: txId, gatewayMessage: gw.message });
        return;
      }
      const depositCheckMatch = method === "POST" ? pathname.match(/^\/api\/wallet\/deposit\/([^/]+)\/check$/) : null;
      if (depositCheckMatch) {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        if (expireStaleDepositsForUser(user.id)) {
          saveStore(store);
        }
        const txId = decodeURIComponent(depositCheckMatch[1]);
        const list = store.transactions[user.id] || [];
        const tx = list.find((item) => item.id === txId && item.type === "Deposit");
        if (!tx) {
          sendJson(res, 404, { error: "Deposit request not found." });
          return;
        }
        if (tx.status === "Approved" || tx.status === "Completed") {
          sendJson(res, 200, {
            ...buildDashboard(user),
            gatewayConfirmed: true,
            gatewayMessage: "Deposit already confirmed by payment gateway."
          });
          return;
        }
        if (tx.status === "Expired") {
          sendJson(res, 200, {
            ...buildDashboard(user),
            gatewayConfirmed: false,
            gatewayMessage: "This deposit request expired after 5 minutes without approval. Please start a new deposit."
          });
          return;
        }
        if (tx.status === "Failed") {
          sendJson(res, 200, {
            ...buildDashboard(user),
            gatewayConfirmed: false,
            gatewayMessage: "Payment gateway reported this deposit failed or expired."
          });
          return;
        }
        const check = await verifyGatewayDeposit(tx);
        if (check.gatewayTxId) {
          tx.gatewayTxId = check.gatewayTxId;
        }
        tx.gatewayProvider = check.provider;
        if (check.outcome === "confirmed") {
          tx.status = "Approved";
          tx.gatewayStatus = "PIN_CONFIRMED";
          tx.note = `Confirmed by ${check.provider} after ${tx.method} PIN approval (${tx.phoneNumber || user.phone})`;
          user.withdrawableWallet += tx.amount;
          saveStore(store);
          sendJson(res, 200, {
            ...buildDashboard(user),
            gatewayConfirmed: true,
            gatewayMessage: check.message
          });
          return;
        }
        if (check.outcome === "failed") {
          tx.status = "Failed";
          tx.gatewayStatus = "FAILED";
          tx.note = `${tx.method} PIN confirmation failed or expired via ${check.provider}`;
          saveStore(store);
          sendJson(res, 200, {
            ...buildDashboard(user),
            gatewayConfirmed: false,
            gatewayMessage: check.message
          });
          return;
        }
        saveStore(store);
        sendJson(res, 200, {
          ...buildDashboard(user),
          gatewayConfirmed: false,
          gatewayMessage: check.message
        });
        return;
      }
      if (method === "POST" && pathname === "/api/wallet/withdraw") {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        if (user.withdrawRestricted) {
          sendJson(res, 403, {
            error: "Withdrawals are currently restricted on your account. Please contact GLOW UGANDA Support Desk."
          });
          return;
        }
        if (!hasVipPlan(user.id)) {
          sendJson(res, 403, {
            error: "Withdrawals are active only after having a VIP product plan. Activate a GLOW UGANDA product plan to unlock withdrawals."
          });
          return;
        }
        const { amount, method: payMethod } = body;
        const numAmount = Number(amount);
        if (!Number.isFinite(numAmount) || numAmount < GLOW_FUNDING_RULES.minWithdrawal) {
          sendJson(res, 400, {
            error: `Minimum withdrawal is ${GLOW_FUNDING_RULES.minWithdrawal.toLocaleString("en-US")} UGX.`
          });
          return;
        }
        if (numAmount > 1e7) {
          sendJson(res, 400, { error: "Single withdrawal limit is 10,000,000 UGX." });
          return;
        }
        const rounded = Math.round(numAmount);
        const depositDone = hasSuccessfulDeposit(user.id);
        const vipActive = hasVipPlan(user.id);
        const bonusUnlocked = vipActive && depositDone;
        const unlockedBonus = bonusUnlocked ? user.bonusWallet : 0;
        const totalAvailableToWithdraw = user.withdrawableWallet + unlockedBonus;
        if (totalAvailableToWithdraw < rounded) {
          if (!bonusUnlocked && user.withdrawableWallet + user.bonusWallet >= rounded) {
            sendJson(res, 400, {
              error: "Welcome bonus and daily check-in credits can only be withdrawn after a successful deposit and VIP activation."
            });
            return;
          }
          sendJson(res, 400, {
            error: bonusUnlocked ? "Insufficient withdrawable balance across your Main Wallet and unlocked Bonus Wallet." : "Insufficient Main Wallet balance. Welcome bonus and daily check-in credits unlock after a successful deposit."
          });
          return;
        }
        if (!user.boundWithdrawAccount) {
          sendJson(res, 400, {
            error: "Please bond your withdrawal account on the Mine page before requesting a payout."
          });
          return;
        }
        const bondedMethod = user.boundWithdrawAccount.method;
        const bondedDestination = `${user.boundWithdrawAccount.accountNumber} (${user.boundWithdrawAccount.accountName})`;
        if (typeof payMethod === "string" && payMethod !== bondedMethod) {
          sendJson(res, 400, {
            error: "Withdrawal channel must match your bonded account in Mine."
          });
          return;
        }
        const fee = Math.round(rounded * (GLOW_FUNDING_RULES.withdrawalFeePercent / 100));
        const netAmount = rounded - fee;
        const bonusDeducted = bonusUnlocked ? Math.min(user.bonusWallet, rounded) : 0;
        const mainDeducted = rounded - bonusDeducted;
        user.bonusWallet -= bonusDeducted;
        user.withdrawableWallet -= mainDeducted;
        const walletLabel = bonusDeducted > 0 && mainDeducted > 0 ? "Split Wallets" : bonusDeducted > 0 ? "Bonus Wallet" : "Withdrawable Wallet";
        const txId = `tx_${crypto2.randomBytes(5).toString("hex")}`;
        const tx = {
          id: txId,
          type: "Withdrawal",
          amount: -rounded,
          fee,
          netAmount,
          walletAffected: walletLabel,
          method: bondedMethod,
          reference: generateReference("WDR"),
          status: "Processing",
          createdAt: (/* @__PURE__ */ new Date()).toISOString(),
          note: `Payout to ${bondedDestination} \xB7 15% fee (${fee.toLocaleString("en-US")} UGX) \xB7 Net ${netAmount.toLocaleString("en-US")} UGX \xB7 Awaiting gateway confirmation`,
          gatewayStatus: "PENDING_GATEWAY",
          bonusDeducted,
          mainDeducted
        };
        const gw = await initiateGatewayWithdraw({
          tx,
          bondedAccount: user.boundWithdrawAccount
        });
        if (gw.configured && !gw.accepted) {
          user.bonusWallet += bonusDeducted;
          user.withdrawableWallet += mainDeducted;
          sendJson(res, 400, { error: gw.message });
          return;
        }
        tx.gatewayProvider = gw.provider;
        if (gw.gatewayTxId) {
          tx.gatewayTxId = gw.gatewayTxId;
        }
        store.transactions[user.id] = store.transactions[user.id] || [];
        store.transactions[user.id].unshift(tx);
        saveStore(store);
        sendJson(res, 200, { ...buildDashboard(user), pendingRequestId: txId, gatewayMessage: gw.message });
        return;
      }
      const withdrawCheckMatch = method === "POST" ? pathname.match(/^\/api\/wallet\/withdraw\/([^/]+)\/check$/) : null;
      if (withdrawCheckMatch) {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const txId = decodeURIComponent(withdrawCheckMatch[1]);
        const list = store.transactions[user.id] || [];
        const tx = list.find((item) => item.id === txId && item.type === "Withdrawal");
        if (!tx) {
          sendJson(res, 404, { error: "Withdrawal request not found." });
          return;
        }
        if (tx.status === "Completed" || tx.status === "Approved") {
          sendJson(res, 200, {
            ...buildDashboard(user),
            gatewayConfirmed: true,
            gatewayMessage: "Withdrawal already confirmed by payment gateway."
          });
          return;
        }
        if (tx.status === "Failed") {
          sendJson(res, 200, {
            ...buildDashboard(user),
            gatewayConfirmed: false,
            gatewayMessage: "Payment gateway reported this payout failed; funds were returned."
          });
          return;
        }
        const check = await verifyGatewayWithdraw(tx);
        tx.gatewayProvider = check.provider;
        if (check.gatewayTxId) {
          tx.gatewayTxId = check.gatewayTxId;
        }
        if (check.outcome === "confirmed") {
          tx.status = "Completed";
          tx.gatewayStatus = "CONFIRMED";
          tx.note = `${tx.note.replace(" \xB7 Awaiting gateway confirmation", "")} \xB7 Confirmed by ${check.provider}`;
          saveStore(store);
          sendJson(res, 200, {
            ...buildDashboard(user),
            gatewayConfirmed: true,
            gatewayMessage: check.message
          });
          return;
        }
        if (check.outcome === "failed") {
          tx.status = "Failed";
          tx.gatewayStatus = "FAILED";
          user.bonusWallet += tx.bonusDeducted ?? 0;
          user.withdrawableWallet += tx.mainDeducted ?? 0;
          tx.note = `Payout failed via ${check.provider} \xB7 Funds returned to wallet`;
          saveStore(store);
          sendJson(res, 200, {
            ...buildDashboard(user),
            gatewayConfirmed: false,
            gatewayMessage: check.message
          });
          return;
        }
        saveStore(store);
        sendJson(res, 200, {
          ...buildDashboard(user),
          gatewayConfirmed: false,
          gatewayMessage: check.message
        });
        return;
      }
      if (method === "POST" && pathname === "/api/payments/gateway/webhook") {
        const sigCheck = verifyGatewayWebhookRequest({
          headers: req.headers,
          rawBody: rawBody || JSON.stringify(body)
        });
        if (!sigCheck.configured) {
          sendJson(res, 503, { error: "Payment gateway webhook secret is not configured." });
          return;
        }
        if (!sigCheck.valid) {
          sendJson(res, 401, { error: "Invalid payment gateway webhook signature." });
          return;
        }
        const webhookBody = body;
        const refCandidate = String(
          webhookBody.data?.tx_ref || webhookBody.data?.reference || webhookBody.tx_ref || webhookBody.reference || ""
        ).trim();
        const gwIdCandidate = String(webhookBody.data?.id || webhookBody.transactionId || "").trim();
        if (!refCandidate && !gwIdCandidate) {
          sendJson(res, 400, { error: "Missing transaction reference." });
          return;
        }
        let targetUser;
        let targetTx;
        for (const u of store.users) {
          const list = store.transactions[u.id] || [];
          const found = list.find(
            (t) => refCandidate && t.reference === refCandidate || gwIdCandidate && t.gatewayTxId === gwIdCandidate
          );
          if (found) {
            targetUser = u;
            targetTx = found;
            break;
          }
        }
        if (!targetUser || !targetTx) {
          sendJson(res, 404, { error: "Referenced transaction not found." });
          return;
        }
        if (expireStaleDepositsForUser(targetUser.id)) {
          saveStore(store);
        }
        const rawStatus = String(webhookBody.data?.status || webhookBody.status || "").toLowerCase();
        const isSuccessHint = rawStatus === "successful" || rawStatus === "completed" || rawStatus === "approved";
        const isFailHint = rawStatus === "failed" || rawStatus === "cancelled" || rawStatus === "reversed";
        if (targetTx.type === "Deposit" && targetTx.status === "Pending") {
          if (gwIdCandidate && !targetTx.gatewayTxId) {
            targetTx.gatewayTxId = gwIdCandidate;
          }
          const verified = await verifyGatewayDeposit(targetTx);
          const confirmed = verified.configured ? verified.outcome === "confirmed" : isSuccessHint && (!webhookBody.data?.currency || webhookBody.data.currency === "UGX") && (webhookBody.data?.amount === void 0 || Number(webhookBody.data.amount) >= targetTx.amount);
          const failed = verified.configured ? verified.outcome === "failed" : isFailHint;
          if (confirmed) {
            targetTx.status = "Approved";
            targetTx.gatewayStatus = "PIN_CONFIRMED";
            targetTx.gatewayProvider = verified.configured ? verified.provider : "Gateway Webhook";
            targetTx.note = `Confirmed by ${targetTx.gatewayProvider} after ${targetTx.method} PIN approval (${targetTx.phoneNumber || targetUser.phone})`;
            targetUser.withdrawableWallet += targetTx.amount;
            saveStore(store);
          } else if (failed) {
            targetTx.status = "Failed";
            targetTx.gatewayStatus = "FAILED";
            targetTx.note = `${targetTx.method} PIN confirmation failed or cancelled`;
            saveStore(store);
          }
        } else if (targetTx.type === "Withdrawal" && targetTx.status === "Processing") {
          if (gwIdCandidate && !targetTx.gatewayTxId) {
            targetTx.gatewayTxId = gwIdCandidate;
          }
          const verified = await verifyGatewayWithdraw(targetTx);
          const confirmed = verified.configured ? verified.outcome === "confirmed" : isSuccessHint;
          const failed = verified.configured ? verified.outcome === "failed" : isFailHint;
          if (confirmed) {
            targetTx.status = "Completed";
            targetTx.gatewayStatus = "CONFIRMED";
            targetTx.gatewayProvider = verified.configured ? verified.provider : "Gateway Webhook";
            targetTx.note = `${targetTx.note.replace(" \xB7 Awaiting gateway confirmation", "")} \xB7 Confirmed by ${targetTx.gatewayProvider}`;
            saveStore(store);
          } else if (failed) {
            targetTx.status = "Failed";
            targetTx.gatewayStatus = "FAILED";
            targetUser.bonusWallet += targetTx.bonusDeducted ?? 0;
            targetUser.withdrawableWallet += targetTx.mainDeducted ?? 0;
            targetTx.note = `Payout failed via payment gateway \xB7 Funds returned to wallet`;
            saveStore(store);
          }
        }
        sendJson(res, 200, { ok: true });
        return;
      }
      if (method === "POST" && pathname === "/api/plans/activate") {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const { planId } = body;
        const plan = GLOW_PRODUCT_PLANS.find((p) => p.id === planId);
        if (!plan) {
          sendJson(res, 404, { error: "Selected GLOW UGANDA product plan does not exist." });
          return;
        }
        if (user.withdrawableWallet < plan.investAmount) {
          const shortfall = plan.investAmount - user.withdrawableWallet;
          sendJson(res, 400, {
            error: `Insufficient deposited/earned balance. Welcome bonus and daily check-ins cannot buy VIP plans \u2014 deposit ${shortfall.toLocaleString("en-US")} UGX more to activate ${plan.productName}.`
          });
          return;
        }
        user.withdrawableWallet -= plan.investAmount;
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        const newPlan = {
          id: `plan_${crypto2.randomBytes(5).toString("hex")}`,
          planId: plan.id,
          rank: plan.rank,
          productName: plan.productName,
          investAmount: plan.investAmount,
          dailyIncome: plan.dailyIncome,
          cycleDays: plan.cycleDays,
          daysClaimed: 0,
          totalEarned: 0,
          activatedAt: nowIso,
          lastClaimedAt: nowIso,
          status: "Active"
        };
        store.activePlans[user.id] = store.activePlans[user.id] || [];
        store.activePlans[user.id].unshift(newPlan);
        store.transactions[user.id] = store.transactions[user.id] || [];
        store.transactions[user.id].unshift({
          id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
          type: "Product Activation",
          amount: -plan.investAmount,
          walletAffected: "Withdrawable Wallet",
          method: plan.productName,
          reference: generateReference("PRD"),
          status: "Completed",
          createdAt: nowIso,
          note: `Activated ${plan.productName} (${plan.cycleDays} Days) using deposited/earned wallet`
        });
        const seenRefIds = /* @__PURE__ */ new Set();
        const distributeCommission = (referrerCode, percent, tier) => {
          if (!referrerCode) return null;
          const node = findReferrerNode(referrerCode);
          if (!node || seenRefIds.has(node.id)) return null;
          seenRefIds.add(node.id);
          const commission = Math.round(plan.investAmount * (percent / 100));
          if (commission > 0) {
            if (node.kind === "admin") {
              const adminAcc = ensureAdminAccount(store);
              adminAcc.withdrawableWallet += commission;
            } else {
              node.user.withdrawableWallet += commission;
            }
            store.transactions[node.id] = store.transactions[node.id] || [];
            store.transactions[node.id].unshift({
              id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
              type: "Referral Bonus",
              amount: commission,
              walletAffected: "Withdrawable Wallet",
              method: `Level ${tier} (${percent}%)`,
              reference: generateReference("REF"),
              status: "Completed",
              createdAt: nowIso,
              note: `${percent}% referral commission from ${user.fullName} (${plan.productName})`
            });
            const memberRecord = (store.team[node.id] || []).find(
              (m) => m.fullName === user.fullName && m.tier === tier
            );
            if (memberRecord) {
              memberRecord.activePlansCount += 1;
              memberRecord.commissionEarned += commission;
            }
          }
          return node;
        };
        const l1 = distributeCommission(user.referredBy, 20, 1);
        const l2 = l1 ? distributeCommission(l1.referredBy, 2, 2) : null;
        if (l2) distributeCommission(l2.referredBy, 1, 3);
        saveStore(store);
        sendJson(res, 201, buildDashboard(user));
        return;
      }
      const userMilestoneMatch = method === "POST" ? pathname.match(/^\/api\/team\/milestones\/([^/]+)\/claim$/) : null;
      if (userMilestoneMatch) {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const milestoneId = decodeURIComponent(userMilestoneMatch[1]);
        const milestone = TEAM_BONUS_MILESTONES.find((m) => m.id === milestoneId);
        if (!milestone) {
          sendJson(res, 404, { error: "Selected Team Bonus milestone does not exist." });
          return;
        }
        user.claimedMilestones = Array.isArray(user.claimedMilestones) ? user.claimedMilestones : [];
        if (user.claimedMilestones.includes(milestone.id)) {
          sendJson(res, 409, { error: `${milestone.title} prize has already been claimed.` });
          return;
        }
        const { teamInvestment } = computeTeamInvestmentForCode(user.referralCode, user.id);
        if (teamInvestment < milestone.targetAmount) {
          sendJson(res, 400, {
            error: `${milestone.title} is locked. Team investment must reach ${milestone.targetAmount.toLocaleString("en-US")} UGX.`
          });
          return;
        }
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        user.claimedMilestones.push(milestone.id);
        user.withdrawableWallet += milestone.rewardAmount;
        store.transactions[user.id] = store.transactions[user.id] || [];
        store.transactions[user.id].unshift({
          id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
          type: "Team Bonus",
          amount: milestone.rewardAmount,
          walletAffected: "Withdrawable Wallet",
          method: `${milestone.title} Reward`,
          reference: generateReference("TMB"),
          status: "Completed",
          createdAt: nowIso,
          note: `${milestone.title} Team Bonus claimed (Target ${milestone.targetAmount.toLocaleString("en-US")} UGX reached)`
        });
        saveStore(store);
        sendJson(res, 200, buildDashboard(user));
        return;
      }
      const planClaimMatch = method === "POST" ? pathname.match(/^\/api\/plans\/([^/]+)\/claim$/) : null;
      if (planClaimMatch) {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        sendJson(res, 403, {
          error: "Manual income collection is disabled. All daily product income reflects automatically after 24 hours."
        });
        return;
      }
      if (method === "GET" && pathname === "/api/admin/status") {
        const envPass = getEnvAdminPasscode();
        sendJson(res, 200, {
          needsSetup: !envPass && !store.adminCredential,
          usesEnvSecret: Boolean(envPass)
        });
        return;
      }
      if (method === "POST" && pathname === "/api/admin/bootstrap") {
        const envPass = getEnvAdminPasscode();
        if (envPass || store.adminCredential) {
          sendJson(res, 409, { error: "Admin passcode is already configured." });
          return;
        }
        const { passcode } = body;
        if (typeof passcode !== "string" || passcode.trim().length < 6) {
          sendJson(res, 400, { error: "Choose an admin passcode of at least 6 characters." });
          return;
        }
        store.adminCredential = hashPassword(passcode.trim());
        saveStore(store);
        sendJson(res, 200, { token: signAdminToken() });
        return;
      }
      if (method === "POST" && pathname === "/api/admin/login") {
        const { passcode } = body;
        if (typeof passcode !== "string" || !passcode.trim()) {
          sendJson(res, 400, { error: "Admin passcode is required." });
          return;
        }
        const candidate = passcode.trim();
        const envPass = getEnvAdminPasscode();
        let ok = false;
        if (envPass) {
          ok = verifyEnvAdminPasscode(candidate, envPass);
        } else if (store.adminCredential) {
          ok = verifyPassword(candidate, store.adminCredential.hash, store.adminCredential.salt);
        } else {
          sendJson(res, 400, { error: "Admin passcode not set up yet." });
          return;
        }
        if (!ok) {
          sendJson(res, 401, { error: "Invalid admin passcode." });
          return;
        }
        sendJson(res, 200, { token: signAdminToken() });
        return;
      }
      if (method === "GET" && pathname === "/api/admin/overview") {
        if (!authenticateAdmin(req, res)) return;
        sendJson(res, 200, buildAdminOverview());
        return;
      }
      const adminMilestoneMatch = method === "POST" ? pathname.match(/^\/api\/admin\/referrals\/milestones\/([^/]+)\/claim$/) : null;
      if (adminMilestoneMatch) {
        if (!authenticateAdmin(req, res)) return;
        const milestoneId = decodeURIComponent(adminMilestoneMatch[1]);
        const milestone = TEAM_BONUS_MILESTONES.find((m) => m.id === milestoneId);
        if (!milestone) {
          sendJson(res, 404, { error: "Selected Team Bonus milestone does not exist." });
          return;
        }
        const adminAcc = ensureAdminAccount(store);
        if (adminAcc.claimedMilestones.includes(milestone.id)) {
          sendJson(res, 409, { error: `${milestone.title} prize has already been claimed.` });
          return;
        }
        const { teamInvestment } = computeTeamInvestmentForCode(adminAcc.referralCode, ADMIN_ACCOUNT_ID);
        if (teamInvestment < milestone.targetAmount) {
          sendJson(res, 400, {
            error: `${milestone.title} is locked. Team investment must reach ${milestone.targetAmount.toLocaleString("en-US")} UGX.`
          });
          return;
        }
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        adminAcc.claimedMilestones.push(milestone.id);
        adminAcc.withdrawableWallet += milestone.rewardAmount;
        store.transactions[ADMIN_ACCOUNT_ID] = store.transactions[ADMIN_ACCOUNT_ID] || [];
        store.transactions[ADMIN_ACCOUNT_ID].unshift({
          id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
          type: "Team Bonus",
          amount: milestone.rewardAmount,
          walletAffected: "Withdrawable Wallet",
          method: `${milestone.title} Reward`,
          reference: generateReference("TMB"),
          status: "Completed",
          createdAt: nowIso,
          note: `${milestone.title} Admin Team Bonus claimed (Target ${milestone.targetAmount.toLocaleString("en-US")} UGX reached)`
        });
        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }
      const adminGrantMatch = method === "POST" ? pathname.match(/^\/api\/admin\/investors\/([^/]+)\/grant$/) : null;
      if (adminGrantMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminGrantMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: "Investor account not found." });
          return;
        }
        const { bonusAmount, planId, note } = body;
        const parsedBonus = bonusAmount ? Math.round(Number(bonusAmount)) : 0;
        const hasBonus = Number.isFinite(parsedBonus) && parsedBonus > 0;
        const plan = typeof planId === "string" && planId.trim() ? GLOW_PRODUCT_PLANS.find((p) => p.id === planId.trim()) : void 0;
        if (typeof planId === "string" && planId.trim() && !plan) {
          sendJson(res, 404, { error: "Selected VIP product plan not found." });
          return;
        }
        if (!hasBonus && !plan) {
          sendJson(res, 400, { error: "Enter a bonus amount or select a VIP product plan to grant." });
          return;
        }
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        const cleanNote = typeof note === "string" && note.trim() ? note.trim() : void 0;
        store.transactions[investor.id] = store.transactions[investor.id] || [];
        if (hasBonus) {
          investor.bonusWallet += parsedBonus;
          store.transactions[investor.id].unshift({
            id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
            type: "Admin Grant",
            amount: parsedBonus,
            walletAffected: "Bonus Wallet",
            method: "Admin Bonus Grant",
            reference: generateReference("ADM"),
            status: "Completed",
            createdAt: nowIso,
            note: cleanNote || `Admin granted +${parsedBonus.toLocaleString("en-US")} UGX bonus`
          });
        }
        if (plan) {
          const grantedPlan = {
            id: `plan_${crypto2.randomBytes(5).toString("hex")}`,
            planId: plan.id,
            rank: plan.rank,
            productName: plan.productName,
            investAmount: plan.investAmount,
            dailyIncome: plan.dailyIncome,
            cycleDays: plan.cycleDays,
            daysClaimed: 0,
            totalEarned: 0,
            activatedAt: nowIso,
            lastClaimedAt: nowIso,
            status: "Active"
          };
          store.activePlans[investor.id] = store.activePlans[investor.id] || [];
          store.activePlans[investor.id].unshift(grantedPlan);
          syncReferrerTeamCount(investor, 1);
          store.transactions[investor.id].unshift({
            id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
            type: "Admin Grant",
            amount: plan.investAmount,
            walletAffected: "Bonus Wallet",
            method: `VIP Grant \xB7 ${plan.productName}`,
            reference: generateReference("VIP"),
            status: "Completed",
            createdAt: nowIso,
            note: cleanNote || `Admin activated VIP plan: ${plan.productName}`
          });
        }
        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }
      const adminAdjustMatch = method === "POST" ? pathname.match(/^\/api\/admin\/investors\/([^/]+)\/adjust$/) : null;
      if (adminAdjustMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminAdjustMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: "Investor account not found." });
          return;
        }
        const { direction, wallet, amount, note } = body;
        if (direction !== "credit" && direction !== "debit") {
          sendJson(res, 400, { error: "Adjustment direction must be credit or debit." });
          return;
        }
        if (wallet !== "withdrawableWallet" && wallet !== "bonusWallet") {
          sendJson(res, 400, { error: "Select Withdrawable Wallet or Bonus Wallet." });
          return;
        }
        const targetWallet = wallet;
        const rounded = Math.round(Number(amount));
        if (!Number.isFinite(rounded) || rounded <= 0) {
          sendJson(res, 400, { error: "Enter a valid adjustment amount greater than 0." });
          return;
        }
        if (direction === "debit" && investor[targetWallet] < rounded) {
          sendJson(res, 400, {
            error: `Insufficient funds in ${targetWallet === "bonusWallet" ? "Bonus Wallet" : "Withdrawable Wallet"} to debit ${rounded.toLocaleString("en-US")} UGX.`
          });
          return;
        }
        investor[targetWallet] += direction === "credit" ? rounded : -rounded;
        const walletLabel = targetWallet === "bonusWallet" ? "Bonus Wallet" : "Withdrawable Wallet";
        const cleanNote = typeof note === "string" && note.trim() ? note.trim() : void 0;
        store.transactions[investor.id] = store.transactions[investor.id] || [];
        store.transactions[investor.id].unshift({
          id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
          type: "Admin Adjustment",
          amount: direction === "credit" ? rounded : -rounded,
          walletAffected: walletLabel,
          method: direction === "credit" ? "Admin Credit" : "Admin Debit",
          reference: generateReference("ADJ"),
          status: "Completed",
          createdAt: (/* @__PURE__ */ new Date()).toISOString(),
          note: cleanNote || `Admin ${direction === "credit" ? "credited" : "debited"} ${rounded.toLocaleString("en-US")} UGX (${walletLabel})`
        });
        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }
      const adminRestrictMatch = method === "PATCH" ? pathname.match(/^\/api\/admin\/investors\/([^/]+)\/withdraw-restriction$/) : null;
      if (adminRestrictMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminRestrictMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: "Investor account not found." });
          return;
        }
        const { restricted } = body;
        investor.withdrawRestricted = Boolean(restricted);
        store.transactions[investor.id] = store.transactions[investor.id] || [];
        store.transactions[investor.id].unshift({
          id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
          type: "Admin Adjustment",
          amount: 0,
          walletAffected: "Withdrawable Wallet",
          method: "Withdrawal Policy",
          reference: generateReference("POL"),
          status: "Completed",
          createdAt: (/* @__PURE__ */ new Date()).toISOString(),
          note: investor.withdrawRestricted ? "Account withdrawals restricted by Admin" : "Account withdrawals re-enabled by Admin"
        });
        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }
      const adminBanMatch = method === "PATCH" ? pathname.match(/^\/api\/admin\/investors\/([^/]+)\/ban$/) : null;
      if (adminBanMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminBanMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: "Investor account not found." });
          return;
        }
        const { banned } = body;
        investor.banned = Boolean(banned);
        store.transactions[investor.id] = store.transactions[investor.id] || [];
        store.transactions[investor.id].unshift({
          id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
          type: "Admin Adjustment",
          amount: 0,
          walletAffected: "Withdrawable Wallet",
          method: "Account Access",
          reference: generateReference("ACC"),
          status: "Completed",
          createdAt: (/* @__PURE__ */ new Date()).toISOString(),
          note: investor.banned ? "Investor account banned by Admin" : "Investor account unbanned by Admin"
        });
        if (investor.banned) {
          disconnectInvestorSockets(investor.id);
        }
        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }
      const adminDeleteInvestorMatch = method === "DELETE" ? pathname.match(/^\/api\/admin\/investors\/([^/]+)$/) : null;
      if (adminDeleteInvestorMatch) {
        if (!authenticateAdmin(req, res)) return;
        const targetId = decodeURIComponent(adminDeleteInvestorMatch[1]);
        const idx = store.users.findIndex((u) => u.id === targetId);
        if (idx === -1) {
          sendJson(res, 404, { error: "Investor account not found." });
          return;
        }
        store.users.splice(idx, 1);
        delete store.activePlans[targetId];
        delete store.transactions[targetId];
        delete store.team[targetId];
        delete store.tickets[targetId];
        if (store.chats) delete store.chats[targetId];
        if (store.chatLastReadByAdmin) delete store.chatLastReadByAdmin[targetId];
        if (store.chatLastReadByInvestor) delete store.chatLastReadByInvestor[targetId];
        disconnectInvestorSockets(targetId);
        saveStore(store);
        for (const sock of adminSockets) {
          sendWs(sock, { type: "chat:admin:init", threads: buildAdminChatThreads() });
        }
        sendJson(res, 200, buildAdminOverview());
        return;
      }
      const adminDeletePlanMatch = method === "DELETE" ? pathname.match(/^\/api\/admin\/investors\/([^/]+)\/plans\/([^/]+)$/) : null;
      if (adminDeletePlanMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminDeletePlanMatch[1]);
        const activePlanId = decodeURIComponent(adminDeletePlanMatch[2]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: "Investor account not found." });
          return;
        }
        const plans = store.activePlans[investor.id] || [];
        const idx = plans.findIndex((p) => p.id === activePlanId);
        if (idx === -1) {
          sendJson(res, 404, { error: "Active product plan not found on investor account." });
          return;
        }
        const [removed] = plans.splice(idx, 1);
        syncReferrerTeamCount(investor, -1);
        store.transactions[investor.id] = store.transactions[investor.id] || [];
        store.transactions[investor.id].unshift({
          id: `tx_${crypto2.randomBytes(5).toString("hex")}`,
          type: "Admin Adjustment",
          amount: 0,
          walletAffected: "Withdrawable Wallet",
          method: "Plan Removed",
          reference: generateReference("RMV"),
          status: "Completed",
          createdAt: (/* @__PURE__ */ new Date()).toISOString(),
          note: `Admin removed product plan: ${removed.productName}`
        });
        saveStore(store);
        sendJson(res, 200, buildAdminOverview());
        return;
      }
      if (method === "POST" && pathname === "/api/support/tickets") {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const { topic, subject, message } = body;
        if (typeof topic !== "string" || !topic.trim()) {
          sendJson(res, 400, { error: "Please choose a support topic." });
          return;
        }
        if (typeof subject !== "string" || subject.trim().length < 3) {
          sendJson(res, 400, { error: "Please enter a brief subject." });
          return;
        }
        if (typeof message !== "string" || message.trim().length < 8) {
          sendJson(res, 400, { error: "Please describe your inquiry (at least 8 characters)." });
          return;
        }
        const ticket = {
          id: `tkt_${crypto2.randomBytes(4).toString("hex")}`,
          topic: topic.trim(),
          subject: subject.trim(),
          message: message.trim(),
          status: "Open",
          createdAt: (/* @__PURE__ */ new Date()).toISOString(),
          reply: "Your ticket has been received by the GLOW UGANDA Support Desk. Average response time is under 2 hours (9am - 9pm)."
        };
        store.tickets[user.id] = store.tickets[user.id] || [];
        store.tickets[user.id].unshift(ticket);
        saveStore(store);
        sendJson(res, 201, buildDashboard(user));
        return;
      }
      if (method === "GET" && pathname === "/api/chat") {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        sendJson(res, 200, getInvestorChatState(user.id));
        return;
      }
      if (method === "POST" && pathname === "/api/chat") {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        const { text, clientMessageId } = body;
        if (typeof text !== "string" || !text.trim() || text.trim().length > 1500) {
          sendJson(res, 400, { error: "Enter a message between 1 and 1,500 characters." });
          return;
        }
        const cleanClientId = typeof clientMessageId === "string" && clientMessageId.trim().length > 0 ? clientMessageId.trim().slice(0, 80) : void 0;
        const message = appendAndBroadcastChatMessage({
          userId: user.id,
          senderRole: "investor",
          senderName: user.fullName,
          text: text.trim(),
          clientMessageId: cleanClientId
        });
        sendJson(res, 201, { message, state: getInvestorChatState(user.id) });
        return;
      }
      if (method === "POST" && pathname === "/api/chat/read") {
        const user = authenticateInvestor(req, res);
        if (!user) return;
        store.chatLastReadByInvestor = store.chatLastReadByInvestor || {};
        store.chatLastReadByInvestor[user.id] = (/* @__PURE__ */ new Date()).toISOString();
        saveStore(store);
        sendJson(res, 200, getInvestorChatState(user.id));
        return;
      }
      if (method === "GET" && pathname === "/api/admin/chats") {
        if (!authenticateAdmin(req, res)) return;
        sendJson(res, 200, { threads: buildAdminChatThreads() });
        return;
      }
      const adminChatReadMatch = method === "POST" ? pathname.match(/^\/api\/admin\/chats\/([^/]+)\/read$/) : null;
      if (adminChatReadMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminChatReadMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: "Investor account not found." });
          return;
        }
        store.chatLastReadByAdmin = store.chatLastReadByAdmin || {};
        store.chatLastReadByAdmin[investor.id] = (/* @__PURE__ */ new Date()).toISOString();
        saveStore(store);
        for (const sock of adminSockets) {
          sendWs(sock, { type: "chat:read", userId: investor.id, by: "admin" });
        }
        sendJson(res, 200, { threads: buildAdminChatThreads() });
        return;
      }
      const adminChatSendMatch = method === "POST" ? pathname.match(/^\/api\/admin\/chats\/([^/]+)$/) : null;
      if (adminChatSendMatch) {
        if (!authenticateAdmin(req, res)) return;
        const userId = decodeURIComponent(adminChatSendMatch[1]);
        const investor = store.users.find((u) => u.id === userId);
        if (!investor) {
          sendJson(res, 404, { error: "Investor account not found." });
          return;
        }
        const { text, clientMessageId } = body;
        if (typeof text !== "string" || !text.trim() || text.trim().length > 1500) {
          sendJson(res, 400, { error: "Enter a reply between 1 and 1,500 characters." });
          return;
        }
        const cleanClientId = typeof clientMessageId === "string" && clientMessageId.trim().length > 0 ? clientMessageId.trim().slice(0, 80) : void 0;
        const message = appendAndBroadcastChatMessage({
          userId: investor.id,
          senderRole: "admin",
          senderName: "GLOW UGANDA Admin",
          text: text.trim(),
          clientMessageId: cleanClientId
        });
        sendJson(res, 201, { message, threads: buildAdminChatThreads() });
        return;
      }
      sendJson(res, 404, { error: "API route not found." });
    } catch (err) {
      console.error("API request error:", err);
      const status = typeof err === "object" && err !== null && "status" in err && typeof err.status === "number" ? err.status : 500;
      const message = err instanceof Error && err.message ? err.message : "Internal server error.";
      sendJson(res, status >= 400 && status < 600 ? status : 500, { error: message });
    }
  };
  return {
    handleRequest,
    syncBackgroundTasks,
    sendWs,
    getInvestorChatState,
    buildAdminChatThreads,
    appendAndBroadcastChatMessage
  };
}

// server/vercelEntry.ts
var cachedApi = null;
function getApiApp() {
  if (!cachedApi) {
    cachedApi = createApiApp();
  }
  return cachedApi;
}
async function handler(req, res) {
  try {
    const rawUrl = req.url || "/";
    const parsed = new URL(rawUrl, "http://localhost");
    const rewrittenPath = parsed.searchParams.get("__path");
    if (rewrittenPath) {
      parsed.searchParams.delete("__path");
      const normalizedPath = rewrittenPath.startsWith("/") ? rewrittenPath : `/${rewrittenPath}`;
      const remainingQuery = parsed.searchParams.toString();
      req.url = remainingQuery ? `${normalizedPath}?${remainingQuery}` : normalizedPath;
    }
    const { handleRequest, syncBackgroundTasks } = getApiApp();
    syncBackgroundTasks();
    await handleRequest(req, res);
  } catch (err) {
    console.error("Vercel API handler failure:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      const message = err instanceof Error && err.message ? err.message : "Internal server error.";
      res.end(JSON.stringify({ error: message }));
    }
  }
}
export {
  handler as default
};
