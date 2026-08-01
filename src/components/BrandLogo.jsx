import logoImage from "../assets/memoryweaver-logo.png";

function BrandLogo({ className = "", compact = false }) {
  return (
    <span className={`brand-logo ${compact ? "brand-logo-compact" : ""} ${className}`.trim()}>
      <img src={logoImage} alt="MemoryWeaver — Your life, woven beautifully" />
    </span>
  );
}

export default BrandLogo;
