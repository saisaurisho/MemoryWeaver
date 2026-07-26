export function applyTheme(theme, accent) {
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.setAttribute("data-accent", accent);

  if (theme === "custom") {
    const savedPalette = localStorage.getItem("mw-custom-palette");
    const palette = savedPalette ? JSON.parse(savedPalette) : {
      bgPrimary: "#0b0c10",
      bgCard: "rgba(255, 255, 255, 0.03)",
      textPrimary: "#c5c6c7",
      accentPrimary: "#66fcf1"
    };

    document.documentElement.style.setProperty("--bg-primary", palette.bgPrimary);
    document.documentElement.style.setProperty("--bg-secondary", palette.bgPrimary);
    document.documentElement.style.setProperty("--bg-tertiary", palette.bgPrimary);
    document.documentElement.style.setProperty("--bg-card", palette.bgCard);
    document.documentElement.style.setProperty("--text-primary", palette.textPrimary);
    document.documentElement.style.setProperty("--text-secondary", palette.textPrimary);
    document.documentElement.style.setProperty("--accent-primary", palette.accentPrimary);
    document.documentElement.style.setProperty("--accent-secondary", palette.accentPrimary);
    document.documentElement.style.setProperty("--accent-gradient", `linear-gradient(135deg, ${palette.accentPrimary}, ${palette.accentPrimary}dd)`);
    document.documentElement.style.setProperty("--accent-gradient-hover", `linear-gradient(135deg, ${palette.accentPrimary}dd, ${palette.accentPrimary})`);
    document.documentElement.style.setProperty("--accent-glow", `${palette.accentPrimary}26`);
    document.documentElement.style.setProperty("--accent-transparent", `${palette.accentPrimary}26`);
    document.documentElement.style.setProperty("--accent-border", `${palette.accentPrimary}4d`);
  } else {
    // Remove custom properties
    const properties = [
      "--bg-primary", "--bg-secondary", "--bg-tertiary", "--bg-card",
      "--text-primary", "--text-secondary", "--accent-primary",
      "--accent-secondary", "--accent-gradient", "--accent-gradient-hover",
      "--accent-glow", "--accent-transparent", "--accent-border"
    ];
    properties.forEach((prop) => document.documentElement.style.removeProperty(prop));
  }
}
