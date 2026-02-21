
import React from 'react';

interface LogoProps {
  className?: string;
  showText?: boolean;
}

const Logo: React.FC<LogoProps> = ({ className = "w-12 h-12", showText = false }) => {
  const logoSrc = new URL('../club-logo.png.png', import.meta.url).href;

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <img src={logoSrc} alt="JSTU Programming Club Logo" className="w-full h-full object-contain" />
      {showText && (
        <div className="mt-2 text-center">
          <span className="block text-[1.4rem] font-black tracking-tighter text-[#1e3a8a] leading-none">PROGRAMMING</span>
          <span className="block text-[1.4rem] font-black tracking-tighter text-[#0d9488] leading-none">CLUB</span>
        </div>
      )}
    </div>
  );
};

export default Logo;
