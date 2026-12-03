// Drawn with plain inline styles because it is rendered by next/og (ImageResponse), not the browser.
export function AppIconArt({ size, padded = false }: { size: number; padded?: boolean }) {
  // "padded" keeps the layers inside the safe zone for Android maskable icons
  const inset = Math.round(size * (padded ? 0.26 : 0.19));
  const gap = Math.round(size * 0.05);
  const radius = Math.round(size * 0.05);
  const layer = (color: string) => (
    <div style={{ display: "flex", flex: 1, background: color, borderRadius: radius }} />
  );
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        gap,
        padding: inset,
        background: "#3a7f30",
      }}
    >
      {layer("#f9a8d4")}
      {layer("#fde68a")}
      {layer("#ffffff")}
    </div>
  );
}
