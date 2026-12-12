import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FABRICATION_UPLOAD_FOLDER = "newtonbotics/fabrication-orders";
const FABRICATION_ALLOWED_FORMATS = "png,jpg,jpeg,webp,svg";
const SIGN_RATE_WINDOW_MS = 15 * 60 * 1000;
const SIGN_RATE_LIMIT = 20;
const signAttemptsByIp = new Map();

function isRateLimited(request) {
  const forwarded = request?.headers?.get?.("x-forwarded-for") || "";
  const ip = forwarded.split(",")[0].trim() || request?.headers?.get?.("x-real-ip") || "unknown";
  const now = Date.now();
  const entry = signAttemptsByIp.get(ip);
  if (!entry || now - entry.windowStart >= SIGN_RATE_WINDOW_MS) {
    signAttemptsByIp.set(ip, { windowStart: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > SIGN_RATE_LIMIT;
}

function resolveCloudinaryCredentials() {
  let cloudName = (process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "").trim();
  let apiKey = (process.env.NEXT_PUBLIC_CLOUDINARY_API_KEY || "").trim();
  let apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();

  if ((!cloudName || !apiKey || !apiSecret) && process.env.CLOUDINARY_URL) {
    try {
      const parsed = new URL(process.env.CLOUDINARY_URL);
      cloudName = cloudName || parsed.hostname;
      apiKey = apiKey || decodeURIComponent(parsed.username);
      apiSecret = apiSecret || decodeURIComponent(parsed.password);
    } catch {
      // ignore malformed CLOUDINARY_URL
    }
  }

  return { cloudName, apiKey, apiSecret };
}

export async function POST(request) {
  if (isRateLimited(request)) {
    return NextResponse.json(
      { success: false, message: "Too many upload requests. Please try again later." },
      { status: 429 }
    );
  }

  const { cloudName, apiKey, apiSecret } = resolveCloudinaryCredentials();
  if (!cloudName || !apiKey || !apiSecret) {
    return NextResponse.json(
      { success: false, message: "Image upload storage is not configured." },
      { status: 503 }
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = {
    allowed_formats: FABRICATION_ALLOWED_FORMATS,
    folder: FABRICATION_UPLOAD_FOLDER,
    timestamp,
  };

  const signature = cloudinary.utils.api_sign_request(paramsToSign, apiSecret);
  return NextResponse.json({
    success: true,
    signature,
    timestamp,
    cloudName,
    apiKey,
    folder: FABRICATION_UPLOAD_FOLDER,
    allowedFormats: FABRICATION_ALLOWED_FORMATS,
  });
}
