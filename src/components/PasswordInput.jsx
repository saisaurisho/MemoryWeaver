import { useState } from "react";

function PasswordInput({
  label,
  name,
  value,
  onChange,
  placeholder = "Enter your password",
  error,
  autoComplete,
}) {

  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="form-group">

      <label htmlFor={name}>
        {label}
      </label>

      <div className="password-wrapper">

        <input
          id={name}
          name={name}
          type={showPassword ? "text" : "password"}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={error ? "input-error" : ""}
        />

        <button
          type="button"
          className="password-toggle"
          onClick={() => setShowPassword(!showPassword)}
          aria-label={
            showPassword
              ? "Hide password"
              : "Show password"
          }
        >
          {showPassword ? "Hide" : "Show"}
        </button>

      </div>

      {error && (
        <span className="error-message">
          {error}
        </span>
      )}

    </div>
  );
}

export default PasswordInput;