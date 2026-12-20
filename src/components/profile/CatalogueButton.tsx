'use client';

import { useRef, type ReactNode } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import '@/components/tiptap-ui-primitive/button/button-colors.scss';
import '@/components/tiptap-ui-primitive/button/button.scss';

// Preserve the magnetic hover and fluid fill without loading editor or tooltip code.
export function CatalogueButton({ children, className, onClick }: {
  children: ReactNode;
  className: string;
  onClick: () => void;
}) {
  const innerRef = useRef<HTMLButtonElement>(null);
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const springConfig = { damping: 15, stiffness: 150, mass: 0.1 }
  const springX = useSpring(x, springConfig)
  const springY = useSpring(y, springConfig)

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!innerRef.current) return
    const rect = innerRef.current.getBoundingClientRect()
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2
    const distanceX = e.clientX - centerX
    const distanceY = e.clientY - centerY

    x.set(distanceX * 0.2)
    y.set(distanceY * 0.2)
  }

  const handleMouseLeave = () => {
    x.set(0)
    y.set(0)
  }

  const innerContent = (
    <>
      <span className="tiptap-button-content relative z-10 flex items-center justify-center gap-[inherit] pointer-events-none">
        {children}
      </span>
      <span className="tiptap-button-fluid-fill" />
    </>
  )

  return (
    <motion.button
      type="button"
      data-slot="tiptap-button"
      className={'tiptap-button ' + className}
      ref={innerRef}
      data-style="ghost"
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      whileTap={{ scale: 0.95 }}
      style={{ x: springX, y: springY }}
    >
      {innerContent}
    </motion.button>
  );
}
