import { z } from 'zod';

interface PagesContext {
  request: Request;
  env: {
    INITIAL_OWNER_EMAIL?: string;
  };
}

const EmailSchema = z.object({ email: z.string().trim().email().max(200) });

export async function onRequestPost(context: PagesContext): Promise<Response> {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ allowed: false, error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = EmailSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { allowed: false, error: 'Please enter a valid email address.' },
      { status: 400 },
    );
  }

  const configured = (context.env?.INITIAL_OWNER_EMAIL || '').trim().toLowerCase();
  if (!configured) {
    return Response.json({ allowed: true, lockedByEnv: false });
  }

  if (parsed.data.email.toLowerCase() !== configured) {
    return Response.json(
      {
        allowed: false,
        lockedByEnv: true,
        error: 'This email does not match the INITIAL_OWNER_EMAIL configured on the server.',
      },
      { status: 403 },
    );
  }

  return Response.json({ allowed: true, lockedByEnv: true });
}
