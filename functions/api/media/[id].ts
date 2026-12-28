import firebaseConfig from '../../../firebase-applet-config.json';

interface FirestoreStringField {
  stringValue?: string;
}

const ALLOWED_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png']);
const SAFE_MEDIA_ID_RE = /^[a-zA-Z0-9_\-]{6,128}$/;

const FIRESTORE_REST_BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
  firebaseConfig.projectId,
)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents`;

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function onRequestGet(mediaId: string): Promise<Response> {
  if (!SAFE_MEDIA_ID_RE.test(mediaId)) {
    return new Response('Invalid media ID', { status: 400 });
  }

  try {
    const url = `${FIRESTORE_REST_BASE}/productMedia/${encodeURIComponent(mediaId)}?key=${encodeURIComponent(
      firebaseConfig.apiKey,
    )}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (res.status === 404) {
      return new Response('Image not found', { status: 404 });
    }
    if (!res.ok) {
      return new Response('Failed to load image', { status: 502 });
    }

    const doc = (await res.json()) as {
      fields?: {
        contentType?: FirestoreStringField;
        dataBase64?: FirestoreStringField;
      };
    };

    const contentType = doc.fields?.contentType?.stringValue || '';
    const dataBase64 = doc.fields?.dataBase64?.stringValue || '';

    if (!ALLOWED_TYPES.has(contentType) || !dataBase64) {
      return new Response('Corrupt media record', { status: 500 });
    }

    const bytes = base64ToBytes(dataBase64);
    return new Response(bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Unable to load image right now', { status: 503 });
  }
}
