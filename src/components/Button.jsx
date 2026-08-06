function Button({
  children,
  type = "button",
  disabled = false,
  className = "",
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`app-button ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export default Button;