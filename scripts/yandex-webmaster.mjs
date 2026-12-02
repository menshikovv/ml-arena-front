export function yandexWebmasterPlugin(value) {
  const code = value?.trim();
  if (code && !/^[a-zA-Z0-9_-]{1,128}$/.test(code)) {
    throw new Error("VITE_YANDEX_WEBMASTER_VERIFICATION must contain only the verification code.");
  }
  return {
    name: "yandex-webmaster-verification",
    apply: "build",
    transformIndexHtml() {
      return code ? [{
        tag: "meta",
        attrs: { name: "yandex-verification", content: code },
        injectTo: "head",
      }] : [];
    },
  };
}
