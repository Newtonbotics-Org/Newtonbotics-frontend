import { NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FABRICATION_UPLOAD_FOLDER = "newtonbotics/fabrication-orders";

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

export async function POST() {
  const { cloudName, apiKey, apiSecret } = resolveCloudinaryCredentials();
  if (!cloudName || !apiKey || !apiSecret) {
    return NextResponse.json(
      { success: false, message: "Image upload storage is not configured." },
      { status: 503 }
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = {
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
  });
}
