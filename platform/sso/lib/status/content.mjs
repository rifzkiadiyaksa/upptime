export const CONTENT_FIELDS = {
  services: { name: 120, group: 80, description: 500 },
  incidents: { title: 180, description: 4000, rootCause: 8000, message: 4000 },
  maintenance: { title: 180, description: 4000 },
};
export const CONTENT_LOCALES = ["en-US", "id-ID"];

// Validate both copies before any database write; do not silently truncate one language.
export function contentInput(value, resource) {
  if (value === undefined) return null; // Older clients keep their existing translations.
  const fields = CONTENT_FIELDS[resource];
  const object = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (
    !fields ||
    !object(value) ||
    Object.keys(value).some((l) => !CONTENT_LOCALES.includes(l))
  )
    throw Error("Invalid translated content.");
  /** @type {Record<string, Record<string, string>>} */
  const result = {};
  for (const locale of CONTENT_LOCALES) {
    if (
      !object(value[locale]) ||
      Object.keys(value[locale]).some((key) => !(key in fields))
    )
      throw Error("Invalid translated content.");
    result[locale] = {};
    for (const [field, limit] of Object.entries(fields)) {
      const text = value[locale][field] ?? "";
      if (typeof text !== "string" || text.length > limit)
        throw Error("Invalid translated content or text limit exceeded.");
      result[locale][field] = text.trim();
    }
  }
  const required = resource === "services" ? ["name", "group"] : ["title"];
  for (const field of Object.keys(fields)) {
    if (
      (required.includes(field) ||
        CONTENT_LOCALES.some((l) => result[l][field])) &&
      CONTENT_LOCALES.some((l) => !result[l][field])
    )
      throw Error(
        "Complete both English and Indonesian content before saving.",
      );
  }
  return result;
}

export function withoutMessage(translations) {
  return (
    translations &&
    Object.fromEntries(
      CONTENT_LOCALES.map((locale) => {
        const { message, ...fields } = translations[locale];
        return [locale, fields];
      }),
    )
  );
}

export function automaticIncidentContent(name, threshold, reason = "") {
  return {
    "en-US": {
      title: name + " is unavailable",
      description:
        `Monitoring detected ${threshold} consecutive failed checks.` +
        (reason ? " " + reason : ""),
      rootCause: "",
    },
    "id-ID": {
      title: name + " tidak tersedia",
      description:
        `Monitoring mendeteksi ${threshold} pemeriksaan gagal berturut-turut.` +
        (reason ? " " + reason : ""),
      rootCause: "",
    },
  };
}

export const automaticUpdateContent = (recovered = false) => ({
  "en-US": {
    message: recovered
      ? "The latest check confirms the service has recovered."
      : "Repeated monitoring failures confirmed. Investigation is required.",
  },
  "id-ID": {
    message: recovered
      ? "Pemeriksaan terbaru memastikan layanan telah pulih."
      : "Kegagalan monitoring berulang telah dikonfirmasi. Investigasi diperlukan.",
  },
});
