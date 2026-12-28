export async function onRequestGet(): Promise<Response> {
  return Response.json({ status: 'ok', service: 'pink-store-eg' });
}
