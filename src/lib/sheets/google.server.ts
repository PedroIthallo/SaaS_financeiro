import { createHmac, createSign } from "node:crypto";

const SCOPE = "https://www.googleapis.com/auth/spreadsheets";
let cached: { token: string; expires: number } | null = null;

export function serviceAccount() {
  const email = process.env["GOOGLE_SERVICE_ACCOUNT_EMAIL"] ?? "";
  const key = (process.env["GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY"] ?? "").replace(/\\n/g, "\n");
  return { email, key, configured: Boolean(email && key) };
}

const b64 = (value: string | Buffer) => Buffer.from(value).toString("base64url");

async function accessToken(): Promise<string> {
  const { email, key, configured } = serviceAccount();
  if (!configured) throw new Error("A integração com planilhas ainda não foi ativada.");
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;

  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(
    JSON.stringify({
      iss: email,
      scope: SCOPE,
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  )}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${b64(signature)}`,
    }),
  });
  if (!response.ok) throw new Error("Não consegui autenticar com o Google.");
  const json = (await response.json()) as { access_token: string; expires_in: number };
  cached = { token: json.access_token, expires: Date.now() + json.expires_in * 1000 };
  return json.access_token;
}

async function google<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${path}`, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${await accessToken()}`,
      "content-type": "application/json",
    },
  });
  if (response.status === 403 || response.status === 404) {
    throw new Error(
      "Não tenho acesso a essa planilha. Compartilhe com o e-mail do app, como editor, e confira o link.",
    );
  }
  if (!response.ok) throw new Error(`O Google Planilhas respondeu com erro (${response.status}).`);
  return (await response.json()) as T;
}

const q = (sheet: string) => encodeURIComponent(`'${sheet.replace(/'/g, "''")}'`);

export async function sheetTitles(id: string): Promise<string[]> {
  const meta = await google<{ sheets: { properties: { title: string } }[] }>(
    `${id}?fields=sheets.properties.title`,
  );
  return meta.sheets.map((s) => s.properties.title);
}

export async function readRows(id: string, sheet: string): Promise<string[][]> {
  const data = await google<{ values?: string[][] }>(
    `${id}/values/${q(sheet)}!A1:J1000?valueRenderOption=FORMATTED_VALUE`,
  );
  return data.values ?? [];
}

export async function writeCells(
  id: string,
  sheet: string,
  updates: { range: string; values: string[][] }[],
) {
  if (updates.length === 0) return;
  await google(`${id}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      valueInputOption: "RAW",
      data: updates.map((u) => ({
        range: `'${sheet.replace(/'/g, "''")}'!${u.range}`,
        values: u.values,
      })),
    }),
  });
}

export async function addSheet(id: string, title: string) {
  await google(`${id}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: [{ addSheet: { properties: { title } } }] }),
  });
}

/** Código de verificação do espaço de trabalho: só quem o recebeu do app consegue colá-lo na planilha. */
export function proofCode(workspaceId: string): string {
  const { key } = serviceAccount();
  const digest = createHmac("sha256", key || "sem-chave")
    .update(`sheet-proof:${workspaceId}`)
    .digest("hex");
  return `saasfin-${digest.slice(0, 20)}`;
}
