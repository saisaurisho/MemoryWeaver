function Button({
  children,
  type = "button",
  disabled = false,
  className = "",
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`app-button ${className}`}
    >
      {children}
    </button>
  );
}

export default Button;