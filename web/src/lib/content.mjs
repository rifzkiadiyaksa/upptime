export const CONTENT_LOCALES = ["en-US", "id-ID"];

export function localizedContent(record, field, locale, translate = (s) => s) {
  if (!record) return "";
  const translations = record.translations || {};
  for (const language of [
    locale,
    ...CONTENT_LOCALES.filter((l) => l !== locale),
  ]) {
    if (typeof translations[language]?.[field] === "string")
      return translations[language][field];
  }
  const legacy = typeof record[field] === "string" ? record[field] : "";
  if (locale === "id-ID") {
    if (field === "message" || field === "description") {
      const duration = (value) =>
        value.replace(
          /\b(days?|hours?|minutes?|seconds?)\b/g,
          (unit) =>
            ({
              day: "hari",
              days: "hari",
              hour: "jam",
              hours: "jam",
              minute: "menit",
              minutes: "menit",
              second: "detik",
              seconds: "detik",
            })[unit],
        );
      if (/^Resolved: .+ is back up in [a-f0-9]+ after .+\.$/i.test(legacy))
        return legacy.replace(
          /^Resolved: (.+) is back up in ([a-f0-9]+) after (.+)\.$/i,
          (_, name, commit, elapsed) =>
            `Selesai: ${name} kembali beroperasi pada commit ${commit} setelah ${duration(elapsed)}.`,
        );
      if (/^In [a-f0-9]+, .+ was down:/i.test(legacy))
        return legacy
          .replace(
            /^In ([a-f0-9]+), (.+) was down:/i,
            "Pada commit $1, $2 mengalami gangguan:",
          )
          .replace(/- HTTP code:/g, "- Kode HTTP:")
          .replace(/- Response time:/g, "- Waktu respons:");
      if (legacy.startsWith("Original report: "))
        return legacy.replace("Original report: ", "Laporan asli: ");
    }

    if (field === "title")
      return legacy.replace(
        / is (down|unavailable)$/,
        (_, state) => " " + translate("is " + state),
      );
    if (field === "description")
      return translate(legacy).replace(
        /^Monitoring detected (\d+) consecutive failed checks\./,
        "Monitoring mendeteksi $1 pemeriksaan gagal berturut-turut.",
      );
  }
  return translate(legacy);
}

// Existing unlabelled prose is kept visible for review, never presented as a translation.
export function contentDraft(record, resource, translateIndonesian = (s) => s) {
  const fields =
    resource === "services"
      ? ["name", "group", "description"]
      : resource === "incidents"
        ? ["title", "description", "rootCause", "message"]
        : ["title", "description"];
  return Object.fromEntries(
    CONTENT_LOCALES.map((locale) => [
      locale,
      Object.fromEntries(
        fields.map((field) => {
          if (field === "message") return [field, ""];
          const stored = record.translations?.[locale]?.[field];
          if (typeof stored === "string") return [field, stored];
          if (
            resource === "services" &&
            (field === "name" || field === "group")
          )
            return [
              field,
              locale === "id-ID" && field === "group"
                ? translateIndonesian(record[field] || "Services")
                : record[field] || (field === "group" ? "Services" : ""),
            ];
          return [field, ""];
        }),
      ),
    ]),
  );
}
