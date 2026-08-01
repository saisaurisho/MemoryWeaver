function FeatureCard({ number, icon: Icon, title, description, children }) {
  return <article className="landing-feature-card">
    <div className="feature-top"><span className="feature-icon"><Icon size={25} strokeWidth={1.8} /></span><b>{number}</b></div>
    <h3>{title}</h3><i />
    <p>{description}</p>
    <div className="feature-art">{children}</div>
  </article>;
}
export default FeatureCard;
