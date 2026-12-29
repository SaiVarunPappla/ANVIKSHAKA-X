import { useEffect, useRef } from 'react';
import './ShinyButton.css';

export default function ShinyButton({
  label,
  onClick,
  children, // Support JSX children for icon + text
  fillColor = '#0E1513',
  labelColor = '#E6F1EE',
  accentColor = '#2DD4BF',
  accentSoftColor = '#5EEAD4',
  cornerRadius = 6,
  showSpeckle = true,
  speckleOpacity = 0.25,
  disabled = false,
  className = '',
}) {
  const buttonRef = useRef(null);

  useEffect(() => {
    const button = buttonRef.current;
    if (!button) return;

    button.style.setProperty('--shiny-cta-fill-color', fillColor);
    button.style.setProperty('--shiny-cta-label-color', labelColor);
    button.style.setProperty('--shiny-cta-accent-color', accentColor);
    button.style.setProperty('--shiny-cta-accent-soft-color', accentSoftColor);
    button.style.setProperty('--shiny-cta-corner-radius', `${cornerRadius}px`);
    button.style.setProperty('--shiny-cta-speckle-opacity', showSpeckle ? speckleOpacity : '0');
  }, [fillColor, labelColor, accentColor, accentSoftColor, cornerRadius, showSpeckle, speckleOpacity]);

  return (
    <button
      ref={buttonRef}
      onClick={onClick}
      disabled={disabled}
      className={`shiny-cta ${className}`}
      type="button"
    >
      <span className="shiny-cta__wrapper">
        <span className="shiny-cta__bg" />
        <span className="shiny-cta__border" />
        <span className="shiny-cta__label">
          {children || label}
        </span>
      </span>
    </button>
  );
}
