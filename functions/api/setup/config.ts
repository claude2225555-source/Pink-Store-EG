interface PagesContext {
  env: {
    INITIAL_OWNER_EMAIL?: string;
  };
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const configured = (context.env?.INITIAL_OWNER_EMAIL || '').trim();
  return Response.json({ hasConfiguredOwnerEmail: configured.length > 0 });
}
