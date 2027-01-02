// Finds names that do not exist, like a variable never declared. No style rules on purpose.
// The browser names are listed one by one: the full list has "name", "top" and "status", which would hide the same mistake.
const all = (names) => Object.fromEntries(names.split(" ").map((n) => [n, "readonly"]));
const rules = { "no-undef": "error" };
module.exports = [
  { ignores: ["vendor/", "dist/"] },
  { files: ["js/**/*.js"], languageOptions: { sourceType: "script", globals: all("window document navigator location history localStorage Chess fetch URL Blob Audio AudioContext Option Worker Path2D CustomEvent AbortSignal MutationObserver ResizeObserver IntersectionObserver SpeechSynthesisUtterance speechSynthesis performance btoa structuredClone matchMedia getComputedStyle requestAnimationFrame setTimeout clearTimeout setInterval clearInterval addEventListener removeEventListener innerWidth innerHeight scrollTo scrollBy") }, rules },
  { files: ["sw.js"], languageOptions: { sourceType: "script", globals: all("self caches fetch location URL crypto setTimeout") }, rules },
  { files: ["test/*.js", "tools/*.js", "eslint.config.js"], languageOptions: { sourceType: "commonjs", globals: all("console process window localStorage structuredClone setTimeout setImmediate fetch URL Response WebSocket crypto Buffer __dirname __filename") }, rules },
];
