export const SSO = "https://sso.rifzki.my.id";
export const API = process.env.NODE_ENV === "development" ? "/api/status" : SSO + "/api/status";
export async function get<T>(path: string): Promise<T> {
  const r = await fetch(API + path, {
    credentials: "omit",
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error("Status data could not be loaded.");
  return r.json();
}
export function downloadCsv(
  name: string,
  headers: string[],
  rows: unknown[][],
) {
  const escape = (v: unknown) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@-]/, "'")
      .replaceAll('"', '""') +
    '"';
  const a = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob(
      [
        "\uFEFF" +
          [headers, ...rows]
            .map((row) => row.map(escape).join(","))
            .join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  a.href = url;
  a.download = name + ".csv";
  a.click();
  URL.revokeObjectURL(url);
}
