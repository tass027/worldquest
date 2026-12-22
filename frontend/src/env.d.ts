/** Manifest of drop-in art found under the repository's assets/ folder (see vite/assets-plugin.ts). */
declare module 'virtual:wq-assets' {
  const manifest: Record<string, string>;
  export default manifest;
}
